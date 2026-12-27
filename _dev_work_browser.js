/* Development only. Loopback static server, fresh browser context, fictional
 * fixtures in memory. Optional original references are never copied or logged. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium}=require("playwright"),{PDFDocument,degrees}=require("pdf-lib");
const XLSX=require("./lib/sheets/xlsx.full.min.js"),Fill=require("./pdffill"),S=require("./schedule");
const file=(name,data,mimeType="text/csv")=>({name,buffer:Buffer.from(data),mimeType});
const csv=(name,text)=>file(name+".csv",text);
async function pdf(lines,image,rotation=0) {
  const doc=await PDFDocument.create();
  if(lines)doc.addPage().drawText(lines.join("\n"),{x:36,y:740,size:14,lineHeight:24});
  if(image){
    const page=doc.addPage([700,180]);
    page.drawImage(await doc.embedPng(image),{x:0,y:0,width:700,height:180});
    page.setRotation(degrees(rotation));
  }
  return file("schedule.pdf",await doc.save(),"application/pdf");
}
function sheet(type) {
  const book=XLSX.utils.book_new();
  const data=XLSX.utils.aoa_to_sheet([["Date","Start","End"],["2027-02-03",8/24,14/24]]);
  data.B2.z=data.C2.z="hh:mm";
  XLSX.utils.book_append_sheet(book,data,"Work");
  return file("data."+type,XLSX.write(book,{type:"buffer",bookType:type}),"application/octet-stream");
}
const first=csv("early","Pay Period 2027-02-01 - 2027-02-15\nDate,Start,End\n2027-02-03,4 PM,6 PM\n2027-02-05,8 AM,10 AM");
const second=csv("late","Pay Period 2027-02-16 - 2027-02-28\nDate,Start,End\n2027-02-17,8 AM,10 AM\n2027-02-17,4 PM,6 PM");
async function run(browser,url) {
  const p=await browser.newPage({viewport:{width:1440,height:900},timezoneId:"Pacific/Honolulu"});
  p.setDefaultTimeout(6500);
  const errors=[],downloads=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("download",d=>downloads.push(d));
  p.on("dialog",d=>d.accept());
  await p.route("**/*",r=>{
    if(!r.request().url().startsWith(url+"/")||r.request().method()!=="GET"){errors.push("Unexpected request");return r.abort();}
    return r.continue();
  });
  const $=s=>p.locator(s),click=s=>$(s).click(),text=s=>$(s).innerText();
  const day=d=>'[data-date="'+d+'"]';
  async function start(y=2027,m=1) {
    await p.goto(url);
    await p.fill("#year",String(y));await p.selectOption("#month",String(m));
  }
  async function choose(files) {
    const pick=p.waitForEvent("filechooser");
    await click("#importWork");
    await (await pick).setFiles(files);
    await p.waitForFunction(()=>document.querySelector(".import-effect")||readProgress.innerText.startsWith("No files"),null,{timeout:90000});
  }
  async function target(index,value) {
    const list=$(".target-job").nth(index);
    await list.selectOption({index:value});
  }
  async function confirm(){
    assert(await $("#workReview button.primary").isEnabled(),await $("#reviewContent > p[role=alert]").textContent());
    await click("#workReview button.primary");assert(await $("#workReview").isHidden());
  }
  async function star(f) {
    await p.setInputFiles("#scheduleFile",f);
    await $(".import-confirm input").check();
    await click("#importReview .primary");
    await $("#importReview").waitFor({state:"hidden"});
  }
  async function readForms(){
    downloads.length=0;
    await click("#generate");
    await p.waitForFunction(()=>document.getElementById("status")?.textContent.includes("downloaded"));
    for(let i=0;i<60&&downloads.length<3;i++)await p.waitForTimeout(100);
    assert.equal(downloads.length,3);
    const snapshot={};
    for(const download of downloads){
      const key=download.suggestedFilename().slice(3,6);
      const bytes=fs.readFileSync(await download.path());
      const doc=await PDFDocument.load(bytes),form=doc.getForm(),spec=Fill.FORMS[key];
      const data=spec.suffixes.map(s=>Object.values(spec.cols).map(col=>form.getTextField(col+s).getText()||"")).filter(r=>r[1]);
      assert(data.length&&data.every(r=>r[1]==="ART 101"&&r[2]&&r[3]&&+r[4]>0));
      const v=data.map(r=>r.join(" ")).join(" ");
      assert(!v.includes("Work"));
      if(key==="817") for(const f of form.getFields()){
        if(!Object.values(spec.header).includes(f.getName())&&!Object.values(spec.cols).some(c=>f.getName().startsWith(c)))assert(!f.getText?.());
      }
      snapshot[key]=data;
      if(process.env.BTH_RENDER_DIR)fs.writeFileSync(path.join(process.env.BTH_RENDER_DIR,key+".pdf"),bytes);
    }
    assert.deepEqual(snapshot["817"],snapshot["819"]);
    assert.equal(snapshot["816"].reduce((n,r)=>n+Number(r[4]),0),8);
    assert.equal(snapshot["819"].reduce((n,r)=>n+Number(r[4]),0),8);
    return snapshot;
  }
  const registration=await pdf(["Alex Example | Program","ART 101: Studio","Campus: Hilo","When/Where: W (1515 to 1715) / ROOM","Credits: 2","Start date: FEB 01 2027","End date: FEB 28 2027"]);
  const snapshot=async()=>{
    const intervals=[];
    for(const date of ["2027-02-03","2027-02-05","2027-02-17"]) {
      await click(day(date));
      intervals.push((await $("#dayDetails .job-summary .hint").allTextContents()).map(t=>t.split(" · ")[0]));
    }
    return [await text("#calendar"),await text("#overlaps"),await text("#hpTotalVal"),await readForms(),intervals];
  };
  const setup=async()=>{
    await start();
    for(const key of ["816","817","819"])await click("#form"+key);
  };
  await setup();await star(registration);await choose([first,second]);await target(1,1);await confirm();
  assert.equal(await $(".date-cell .work-tag").count(),3);
  assert.equal(await $("#overlaps .class-error").count(),2);
  const baseline=await snapshot();
  assert.deepEqual(baseline[4],[["4:00pm–6:00pm"],["8:00am–10:00am"],["8:00am–10:00am","4:00pm–6:00pm"]]);
  await star(registration);assert.equal(await $("#classList .class-item").count(),1);
  await choose([{...second,name:"renamed.csv"},first]);await target(0,1);await target(1,1);
  assert.match(await text(".import-effect"),/4 duplicates/);await confirm();
  assert.deepEqual(await snapshot(),baseline);
  await setup();
  await choose([second]);await confirm();await choose([first]);await target(0,1);await confirm();await star(registration);
  assert.deepEqual(await snapshot(),baseline);
  await click(day("2027-02-03"));await $("#dayDetails").getByText("Replace hours for this date").click();
  await p.fill("#workEditor .u-start","17:15");await click(".save-work");
  assert.equal(await $("#overlaps .class-error").count(),1);
  const corrected=await snapshot();
  await choose([first]);await target(0,1);assert.equal(await $(".revision").count(),1);
  await click("#cancelWork");assert.deepEqual(await text("#calendar"),corrected[0]);
  await choose([first]);await target(0,1);await p.selectOption(".revision","keep");await confirm();
  assert.deepEqual(await snapshot(),corrected);
  await choose([file("damaged.pdf","bad","application/pdf")]);await click("#cancelWork");
  assert.deepEqual(await text("#calendar"),corrected[0]);
  console.log("PASS: two halves, renamed repeats, reverse separate imports, STAR, corrections, cancellation, bad file and PDF readback");
  await start(2031,11);
  await p.fill(".c-code","TEST");await p.selectOption(".c-credits","2");
  await click(".c-custom-study");await p.selectOption(".s-day","5");await p.fill(".s-start","08:00");await p.fill(".s-hours","2");
  await click("#addUnavailable");
  for(let i=1;i<=5;i++)await $(".work-day").nth(i).check();
  await p.fill(".series-from","2031-12-01");await p.fill(".series-until","2031-12-15");
  await p.fill(".u-start","08:00");await p.fill(".u-end","10:00");await click(".add-unavailable-time");
  await $(".u-start").last().fill("16:00");await $(".u-end").last().fill("18:00");await click(".save-work");
  await click(day("2031-12-12"));await $("#dayDetails").getByText("Replace hours for this date").click();
  await $("#workEditor").getByText("Add another date or range").click();await $(".date-from").last().fill("2031-12-15");
  await p.fill(".u-start","13:00");await p.fill(".u-end","17:00");await click(".save-work");
  assert.match(await text("#dayDetails"),/Study .*8:00am–10:00am/);
  assert.equal(await $(".work-tag").count(),11);
  await click(day("2031-12-05"));assert.match(await text("#dayDetails"),/Study .*10:00am–12:00pm/);
  await $("#dayDetails").getByText("Mark day off").click();await click(".save-work");
  assert.equal(await $(".work-tag").count(),10);await click("#undoWork");
  assert.equal(await $(".work-tag").count(),11);
  console.log("PASS: recurring split shifts, two-date replacement, study, day off and undo");
  for(const type of ["xlsx","xls"]) {
    await start();await choose([sheet(type)]);
    assert.equal(await $(".review-row .u-start").inputValue(),"08:00");
    assert.equal(await $(".review-row .u-end").inputValue(),"14:00");
    await confirm();assert.match(await text(day("2027-02-03")),/Work 6 h/);
  }
  await start();
  await choose([csv("roster","Staff,2027-02-03,2027-02-04\nSam,8 AM - Noon,off\nPat,off,4 PM - 6 PM"),file("broken.pdf","broken","application/pdf")]);
  assert(await $("#workReview .primary").isDisabled());
  await p.selectOption(".employee","Pat");await confirm();assert.equal(await $(".work-tag").count(),1);
  await start();await choose([csv("total","Date,Hours\n2027-02-03,6")]);assert(await $("#workReview .primary").isDisabled());
  await p.fill(".review-row .u-start","08:00");await p.fill(".review-row .u-end","14:00");await p.selectOption(".row-choice","use");await confirm();
  await start(2026,10);await choose([csv("night","Date,Start,End\n2026-11-28,10 PM,6 AM")]);
  await p.selectOption(".row-choice","use");await confirm();assert.match(await text(day("2026-11-28")),/Work 2 h/);
  await p.selectOption("#month","11");assert.match(await text(day("2026-11-29")),/Work 6 h/);
  console.log("PASS: Excel BIFF and OOXML, roster choice, mixed failure, manual repair and overnight across reports");
  await start();
  const image=async(mime,line="2027-02-03    08:00 AM - 02:00 PM")=>Buffer.from(await p.evaluate(({mime,line})=>{
    const c=document.createElement("canvas");c.width=1400;c.height=360;
    const ctx=c.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,1400,360);
    ctx.fillStyle="black";ctx.font="52px Arial";
    ctx.fillText("Date                   Start         End",60,100);ctx.fillText(line,60,230);
    return c.toDataURL(mime,.98).split(",")[1];
  },{mime,line}),"base64");
  const png=await image("image/png");
  const rotated=await pdf(["Date Start End","2027-02-04 08:00 AM - 02:00 PM"],png,90);
  for(const [i,f] of [rotated,file("pic.png",png,"image/png"),file("pic.jpg",await image("image/jpeg"),"image/jpeg"),file("pic.webp",await image("image/webp"),"image/webp")].entries()){
    await start();
    await choose([f]);
    await click(".compare-source summary");
    if(i===0)await p.selectOption(".source-page","2");
    await p.waitForFunction(()=>document.querySelector(".source-view canvas").width>0&&!document.querySelector(".source-view p").textContent);
    await click(".compare-source summary");
    const scan=$(".review-row").last();
    assert.equal(await scan.locator(".shift-date").inputValue(),"2027-02-03",await text("#reviewContent"));
    assert.equal(await scan.locator(".u-start").inputValue(),"08:00");
    assert.equal(await scan.locator(".u-end").inputValue(),"14:00");
    assert(await $("#workReview .primary").isDisabled());
    await scan.locator(".row-choice").selectOption("use");await confirm();
    assert.equal(await $(".work-tag").count(),i===0?2:1);
  }
  await start();await choose([file("missing.png",await image("image/png","2027-02-03    08:00 AM - ???"),"image/png")]);
  assert(await $("#workReview .primary").isDisabled());await click("#cancelWork");
  console.log("PASS: rotated mixed PDF, PNG, JPEG, WebP, incomplete OCR through native file input");
  await start();
  await choose([first,sheet("xlsx"),await pdf(["Date Start End","2027-02-04 9 AM - 11 AM"])]);
  await target(1,2);await target(2,3);await confirm();
  assert.equal(await $("#schedules .job-summary").count(),3);
  await click(day("2027-02-03"));
  assert.equal(await $("#dayDetails .job-summary").count(),2);
  await start();
  await choose([csv("planned","Date,Scheduled Start,Scheduled End\n2027-02-03,1 PM,6 PM")]);await confirm();
  await choose([csv("clock","Date,Reported Start,Reported End\n2027-02-03,1 PM,5 PM")]);await target(0,1);
  assert(await $("#workReview .primary").isDisabled());
  await p.selectOption(".revision","replace");await confirm();
  assert.match(await text(day("2027-02-03")),/Work 4 h/);
  await start();
  await choose([csv("mismatch","Date,Start,Stop\n2027-02-03,1 PM,5 PM\nTotal Hours,6")]);
  assert(await $("#workReview .primary").isDisabled());await click(".accept-difference");await confirm();
  await start();
  await p.setInputFiles("#workFiles",[file("loading.png",png,"image/png"),first]);
  await click("#cancelWork");await p.waitForTimeout(400);
  assert(await $("#workReview").isHidden());
  assert.equal(await $("#schedules .job-summary").count(),0);
  assert.equal(await p.evaluate(()=>document.activeElement.id),"importWork");
  await p.setViewportSize({width:320,height:640});
  await click("#howToBtn");
  await p.focus("#addDates");await p.keyboard.press("Enter");
  await p.fill(".date-from","2027-02-03");await p.fill(".date-until","2027-02-05");
  await p.fill(".u-start","13:00");await p.fill(".u-end","17:00");await click(".save-work");
  assert.equal(await $(".work-tag").count(),3);
  await p.focus(day("2027-02-03"));await p.keyboard.press("Enter");
  assert.equal(await p.evaluate(()=>document.activeElement.id),"dayDetails");
  await choose([first]);
  for(const [width,zoom] of [[320,1],[390,1],[768,1],[1440,1.25],[1440,1.5],[1440,2]]) {
    await p.setViewportSize({width,height:800});
    await p.evaluate(z=>{document.documentElement.style.zoom=z;},zoom);
    const layout=await p.evaluate(()=>[
      document.documentElement.scrollWidth<=innerWidth+1,workReview.scrollWidth<=workReview.clientWidth+1,
      workReview.getBoundingClientRect().top>=0&&workReview.getBoundingClientRect().bottom<=innerHeight+1,
      [...workReview.querySelectorAll("input,select")].every(input=>input.labels.length>0),
      [...calendar.querySelectorAll("button")].every(b=>!!b.textContent)
    ]);
    assert.deepEqual(layout,[true,true,true,true,true],"Width "+width+" at "+zoom);
  }
  await p.keyboard.press("Escape");assert(await $("#workReview").isHidden());assert(await $("#guide").isVisible());
  await p.setViewportSize({width:1440,height:900});
  console.log("PASS: mixed employers, revisions, totals, mid-read cancel, keyboard, labels, phone widths and CSS zoom");
  // Keep source-specific checks and records outside the public tree.
  if(process.env.BTH_PRIVATE_CHECK) {
    await require(path.resolve(process.env.BTH_PRIVATE_CHECK))({start,choose,text,$,confirm,p,day,star,csv,target,click});
  }
  assert.deepEqual(errors,[]);
  assert.equal(await p.evaluate(()=>sessionStorage.length+localStorage.length),0);
  await p.close();
}
(async()=>{
  const {url,server}=await require("./_dev_server")();
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.BTH_BROWSER||"chrome"});
    await run(browser,url);
  } finally {await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
