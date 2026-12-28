/* Dev only. Supply an unpacked kit outside the server root in BTH_KIT.
 * Only original PDF, Word and text files are passed to the browser. */
const {chromium}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {PDFDocument}=require("pdf-lib"),Fill=require("./pdffill"),W=require("./work");
const versionQuery="?v="+require("./package.json").version;
const kit=process.env.BTH_KIT,output=process.env.BTH_RENDER_DIR;
const fixture=(name,text,mimeType="text/plain")=>({name,buffer:Buffer.from(text),mimeType});
const cases=[
  {id:10,name:"Caleb Mercer",school:"Kauai CC",courses:[["BUS 101",1,[[3,720,770]]],["MGT 120",3,[]],["ACC 124",3,[[2,1080,1245]]]],
    prefs:[[2,4,1110],[1,0,780]],counts:[6,1],minutes:[1080,1140],weeks:[395,395,395,395,395],hard:[6,"ACC 124",20],soft:8},
  {id:12,name:"Eli Navarro",school:"UH Maui College",courses:[["BUS 293",2,[[6,540,740]]],["ECON 131",3,[]],["BLAW 200",3,[[2,870,945],[4,870,945]]]],
    prefs:[[2,1,840]],counts:[1,0],minutes:[360,360],weeks:[530,530,530,330,330],hard:[17,"BUS 293",20],soft:12},
  {id:14,name:"Jonah Reed",school:"Kapiolani CC; Honolulu CC; Leeward CC",courses:[["ENG 200",3,[[2,510,585],[4,510,585]]],["ICS 119",3,[]],["BUS 120",3,[[3,1080,1245]]]],
    prefs:[[0,6,540],[1,0,1140]],counts:[0,9],minutes:[0,765],weeks:[495,495,495,495,495],hard:[14,"BUS 120",15],soft:10}
];
const clock=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,"0")).join(":");
const dates=W.range("2026-09-27","2026-10-31");
const fileFor=(id,re)=>{
  const dir=path.join(kit,"cases",String(id));
  return path.join(dir,fs.readdirSync(dir).find(f=>re.test(f)));
};
async function run(browser,url) {
  const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:"Pacific/Honolulu"});
  p.setDefaultTimeout(8000);
  const errors=[],downloads=[];
  p.on("dialog",d=>d.accept());
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
  p.on("console",msg=>{if(msg.type()==="error")console.log(msg.text());});
  p.on("download",d=>downloads.push(d));
  await p.route("**/*",r=>{
    const req=r.request();
    if(req.method()!=="GET" || !req.url().startsWith(url+"/") || ![versionQuery,""].includes(new URL(req.url()).search)){
      errors.push("Unexpected request");return r.abort();
    }
    return r.continue();
  });
  const $=s=>p.locator(s), click=s=>$(s).click();
  async function start(year=2026,month=9) {
    await p.goto(url);
    // Observe the app's own calculations. Do not inject answers or replace results.
    await p.evaluate(()=>{
      const compute=BTHSchedule.compute;
      BTHSchedule.compute=cfg=>{
        const r=compute(cfg);
        window.observed={rules:cfg.commitments,classes:cfg.classes,...r};
        return r;
      };
    });
    await p.fill("#year",String(year));await p.selectOption("#month",String(month));
    for(const id of [816,817,819])await $("#form"+id).check();
  }
  async function drop(selector,files) {
    const parts=files.map(f=>typeof f==="string"?fixture(path.basename(f),fs.readFileSync(f)):f);
    await $(selector).evaluate((el,parts)=>{
      const dt=new DataTransfer();
      for(const [name,base64,type] of parts)dt.items.add(new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],name,{type}));
      for(const type of ["dragenter","dragover","drop"])
        el.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt}));
    },parts.map(f=>[f.name,f.buffer.toString("base64"),f.mimeType]));
  }
  async function choose(selector,files,drag) {
    if(drag)return drop(selector,files);
    const event=p.waitForEvent("filechooser");
    await $(selector).focus();await p.keyboard.press("Enter");
    await (await event).setFiles(files);
  }
  async function star(c,drag=false){
    await choose("#importStar",[fileFor(c.id,/\.pdf$/)],drag);
    await $(".import-confirm").waitFor();
    const rows=await $(".import-course").evaluateAll(boxes=>boxes.map(box=>{
      const [code,credits,from,to]=Array.from(box.querySelectorAll(".grid2 input"),i=>i.value);
      const meetings=Array.from(box.querySelectorAll(".meeting-row"),r=>[+r.querySelector(".m-day").value,
        ...[".m-start",".m-end"].map(s=>BTHSchedule.parseTime(r.querySelector(s).value))]).filter(r=>r[1]!=null);
      return [code,+credits,meetings,from,to,box.querySelector("select").value];
    }));
    assert.deepEqual(await $("#importReview > .grid2 input").evaluateAll(xs=>xs.map(x=>x.value)),[c.name,c.school]);
    assert.deepEqual(rows,c.courses.map(r=>[...r,...(r[0]==="BUS 293"?["2026-08-29","2026-10-17"]:["2026-08-24","2026-12-18"]),r[2].length?"scheduled":"async"]));
    assert.match(await $("#importStatus").innerText(),/3 courses across 2 pages/);
    await $(".import-confirm input").check();await click("#importReview .primary");
    assert(await $("#importReview").isHidden());
    assert.equal(await $(".c-remainder:checked").count(),0);
  }
  async function work(files,drag=false) {
    await choose("#importWork",files,drag);
    await p.waitForFunction(()=>document.querySelector(".import-effect")||readProgress.innerText.startsWith("No files")||workStatus.textContent.includes("Could not load"),null,{timeout:45000});
    assert(await $("#workReview").isVisible(),await $("#workStatus").innerText());
  }
  async function confirm() {
    await $(".import-effect").waitFor();
    if(await $(".verify-note").isVisible())await $(".verify-note").check();
    assert(await $("#workReview .primary").isEnabled(),await $("#reviewContent > [role=alert]").textContent());
    await click("#workReview .primary");
    assert(await $("#workReview").isHidden());
  }
  const state=()=>p.evaluate(()=>{
    const {rules,classes,attendanceRows,studyRows,calendar,conflicts,shortfalls}=observed;
    const rows=arr=>arr.map(r=>({...r,iso:BTHWork.iso(r.dateObj),dateObj:undefined}));
    return {rules,classes,a:rows(attendanceRows),s:rows(studyRows),days:Object.values(calendar),
      conflicts:conflicts.map(c=>[c.date,c.meeting.code,c.minutes]),shortfalls};
  });
  const raw=()=>$(".note-item").evaluateAll(rows=>rows.map(r=>[
    r.querySelector(".note-kind").value,Array.from(r.querySelectorAll(".work-day")).flatMap((n,i)=>n.checked?[i]:[]),
    Array.from(r.querySelectorAll(".shift"),b=>[".u-start",".u-end"].map(s=>b.querySelector(s).value)),
    r.querySelector(".note-choice").value]));
  async function baseline(c,word,reverse) {
    await start();
    if(!reverse)await star(c,!word);
    const noteFile=fileFor(c.id,word?/\.docx$/:/^\d+.*\.txt$/);
    await work([noteFile],word===reverse);
    const info=await $(".note-info").allTextContents();
    for(const [index] of c.prefs)assert(info.some(t=>t.includes(c.courses[index][0])));
    if(c.id===12)assert(info.some(t=>t.includes("BUS 293")&&t.includes("reflection")));
    assert.equal(await $(".note-choice").count(),c.id===12?1:2);
    console.log(c.id,word?"Word":"Prose",reverse?"reverse":"STAR first",JSON.stringify(await raw()));

    await confirm();
    if(reverse)await star(c,true);
    for(const [i,d,t] of c.prefs){
      const item=$("#classList .class-item").nth(i);
      await item.locator(".c-custom-study").check();
      await item.locator(".s-day").first().selectOption(String(d));
      await item.locator(".s-start").first().fill(clock(t));
      assert.equal(await item.locator(".s-hours").first().inputValue(),"");
    }
    return state();
  }
  const schedule=r=>[r.a,r.s,r.conflicts,r.shortfalls,r.days.map(d=>[d.date,d.workMin,d.blocked])];
  const oct=n=>"2026-10-"+String(n).padStart(2,"0");
  function check(c,r,mode="base"){
    assert.deepEqual(r.shortfalls,[]);
    const partial=r.a.every(x=>x.iso>=oct(11)&&x.iso<=oct(24));
    if(mode!=="hard" || partial&&c.hard[0]<11)assert.deepEqual(r.conflicts,[]);
    else assert.deepEqual(r.conflicts,[[oct(c.hard[0]),...c.hard.slice(1)]]);
    assert.deepEqual(r.days.map(d=>d.date),dates);
    const fixed=[];
    const spans=(kind,blocks)=>blocks.map(([startMin,endMin])=>[kind,startMin,endMin]);
    for(const [i,date] of dates.entries()){
      const day=i%7;
      if(partial && (i<14||i>=28))continue;
      for(const [code,,meetings] of c.courses)
        for(const [d,start,end] of meetings)
          if(day===d && (code!=="BUS 293"||date<=oct(17)))fixed.push([date,code,start,end]);
      if(mode==="base"||mode==="partial") {
        const work=c.id===10&&[1,3,5].includes(day)?[[360,540],[840,1020]]:c.id===12&&day===0?[[420,780]]:[];
        const other=c.id===10&&day===2?[[1005,1065]]:c.id===14&&day>0&&day<6?[[855,960],...(day<5?[[1020,1080]]:[])]:[];
        assert.deepEqual(r.days[i].entries.map(b=>[b.kind,b.startMin,b.endMin]),[...spans("work",work),...spans("other",other)]);
      }
    }
    assert.deepEqual(r.a.filter(x=>x.fixed).map(x=>[x.iso,x.code,x.startMin,x.endMin]),fixed);
    const all=r.a.concat(r.s);
    for(const [i,x] of all.entries()){
      if(!x.fixed)for(const b of r.days.find(d=>d.date===x.iso).blocked)assert(x.endMin<=b.startMin||x.startMin>=b.endMin);
      for(const y of all.slice(i+1))if(y.iso===x.iso)assert(x.endMin<=y.startMin||x.startMin>=y.endMin);
    }
    for(let i=0;i<5;i++){
      const week=dates.slice(i*7,i*7+7),days=r.days.slice(i*7,i*7+7);
      const [a,s]=[r.a,r.s].map(rows=>rows.filter(x=>week.includes(x.iso)));
      const min=partial && (i<2||i>3)?0:c.weeks[i];
      assert.deepEqual([W.minutes(a),W.minutes(s)],[min,min]);
      for(const [code] of c.courses)assert.equal(W.minutes(a.filter(x=>x.code===code)),W.minutes(s.filter(x=>x.code===code)));
      if(mode==="base"){
        assert.deepEqual([days.reduce((n,d)=>n+d.workMin,0),W.minutes(days.flatMap(d=>d.blocked))],c.minutes);
        assert.deepEqual(["work","other"].map(k=>days.flatMap(d=>d.entries).filter(x=>x.kind===k).length),c.counts);
        for(const [index,d,start] of c.prefs)assert(s.some(x=>x.iso===week[d]&&x.code===c.courses[index][0]&&x.startMin===start));
      }
    }
  }
  async function forms(c,r,label) {
    downloads.length=0;
    const expected={816:r.a,817:r.s,819:r.s};
    const count=Object.entries(expected).reduce((n,[key,rows])=>n+Math.ceil(rows.length/Fill.capacity(key)),0);
    await click("#generate");
    await p.waitForFunction(()=>/downloaded|Error:/.test(document.querySelector("#status").textContent),null,{timeout:20000});
    for(let i=0;i<120&&downloads.length<count;i++)await p.waitForTimeout(100);
    assert.equal(downloads.length,count,await $("#status").innerText());
    const result={816:[],817:[],819:[]};
    for(const dl of downloads){
      const key=dl.suggestedFilename().slice(3,6),spec=Fill.FORMS[key];
      const bytes=fs.readFileSync(await dl.path());
      const doc=await PDFDocument.load(bytes),form=doc.getForm();
      assert.equal(form.getTextField(spec.header.name).getText(),c.name);
      assert.equal(form.getTextField(spec.header.institution).getText(),c.school);
      const populated=new Set(Object.values(spec.header));
      for(const suffix of spec.suffixes){
        const row=Object.values(spec.cols).map(col=>{
          const name=col+suffix;populated.add(name);
          const field=form.getTextField(name);
          assert(!field.isReadOnly());
          return field.getText()||"";
        });
        if(row.some(Boolean))result[key].push(row);
      }
      for(const field of form.getFields())if(!populated.has(field.getName()))assert(!field.getText?.());
      if(output&&label)fs.writeFileSync(path.join(output,c.id+"-"+label+"-"+dl.suggestedFilename()),bytes);
    }
    for(const [key,rows] of Object.entries(expected)){
      const fields=Fill.splitIntoForms(rows,key).flat().map(x=>[x.date,x.code,x.start,x.end,x.total]);
      assert.deepEqual(result[key],fields);
    }
    assert.deepEqual(result[817],result[819]);
    return result;
  }
  async function challenges(c,base){
    for(const type of ["hard","soft"]){
      await work([fileFor(c.id,type==="hard"?/^conflict/:/^study-change/)],true);
      await confirm();
      const r=await state();
      check(c,r,type);

      if(type==="hard"){
        const expected=c.id===10?[[6,1065,1100]]:c.id===12?[[17,720,780],[24,720,780]]:[[14,1080,1095]];
        for(const [d,start,end] of expected)assert(r.days.find(x=>x.date===oct(d)).entries.some(e=>e.startMin===start&&e.endMin===end));
      }
      if(type==="hard"&&r.conflicts.length){
        assert.match(await $("#overlaps").innerText(),new RegExp(c.hard[2]+" min overlap"));
        await forms(c,r);
      }else if(type==="soft"){
        const date=oct(c.soft),week=Math.floor(dates.indexOf(date)/7);
        const rest=x=>[x.a,x.s].map(rows=>rows.filter(row=>Math.floor(dates.indexOf(row.iso)/7)!==week));
        assert.deepEqual(rest(r),rest(base));
        assert(!r.s.some(x=>x.iso===date&&x.startMin===c.prefs[0][2]));
        assert(r.days.find(x=>x.date===date).entries.some(b=>b.startMin===c.prefs[0][2]&&b.endMin===b.startMin+60));
        console.log("Study placement",c.id,r.s.filter(x=>Math.floor(dates.indexOf(x.iso)/7)===week&&x.code===c.courses[c.prefs[0][0]][0]).map(x=>[x.iso,x.start,x.end]));
      }
      await click("#undoWork");assert.deepEqual(schedule(await state()),schedule(base));
      console.log("PASS",c.id,type,"undo",r.conflicts);
    }
  }
  async function workflow(c){
    let reference,pdfReference;
    for(const reverse of [false,true])for(const word of [true,false]){
      const base=await baseline(c,word,reverse);
      check(c,base);
      assert.equal(base.rules.length,c.id===12?1:2);
      assert(base.rules.every(r=>r.days&&!r.coverage));
      const pdf=await forms(c,base,!reverse?(word?"word":"text"):null);
      if(!reference){reference=schedule(base);pdfReference=pdf;}
      assert.deepEqual(schedule(base),reference);assert.deepEqual(pdf,pdfReference);
      const rows=base.days.flatMap(d=>d.entries);
      console.log("PASS",c.id,"work/blocked/fixed/async/study",W.minutes(rows.filter(x=>x.kind==="work")),W.minutes(rows),
        W.minutes(base.a.filter(x=>x.fixed)),W.minutes(base.a.filter(x=>!x.fixed)),W.minutes(base.s),"PDF rows",pdf[816].length,pdf[817].length,pdf[819].length);
      await work([fileFor(c.id,word?/^\d+.*\.txt$/:/\.docx$/)],true);
      assert.match(await $(".import-effect").innerText(),new RegExp(base.rules.length+(base.rules.length===1?" duplicate skipped":" duplicates skipped")));
      await confirm();
      assert.deepEqual(schedule(await state()),reference);
      assert.deepEqual(await forms(c,base),pdfReference);
      if(reverse)continue;
      await challenges(c,base);
      await p.fill("#startDate",oct(11));await p.fill("#endDate",oct(24));
      const partial=await state();check(c,partial,"partial");
      await forms(c,partial,word?"partial":null);
      if(word)await challenges(c,partial);
      console.log("PASS",c.id,"partial",W.minutes(partial.a),W.minutes(partial.s));
      await work([fileFor(c.id===10?14:10,/\.docx$/)]);
      assert.match(await $("#reviewContent > [role=alert]").textContent(),/Different student/);
      assert(await $("#workReview .primary").isDisabled());await click("#cancelWork");
    }
  }
  async function uploads() {
    await start();
    for(const theme of ["dark","light","system"]){
      await p.selectOption("#themeSelect",theme);
      for(const [width,zoom] of [[320,1],[390,1],[1440,2],[1440,1]]) {
        await p.setViewportSize({width,height:840});
        await p.evaluate(z=>document.documentElement.style.zoom=z,zoom);
        assert(await $(".file-drop").evaluateAll(bs=>bs.length===2&&bs.every(b=>
          b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().right<=innerWidth+1&&
          !!document.getElementById(b.getAttribute("aria-controls")).getAttribute("aria-labelledby"))));
      }
    }
    if(output){
      await p.evaluate(()=>{
        const compare=document.createElement("div");
        compare.id="comparison";
        compare.style.cssText="display:flex;gap:16px;padding:16px";
        for(const b of document.querySelectorAll(".file-drop")){
          const section=document.createElement("section");
          section.className="card";section.style.cssText="flex:1;margin:0";
          section.append(b.closest(".card").querySelector("h2").cloneNode(true),b.cloneNode(true));
          compare.append(section);
        }
        document.body.prepend(compare);
      });
      await $("#comparison").screenshot({path:path.join(output,"uploads.png")});
      await $("#comparison").evaluate(el=>el.remove());
    }
    const note=fixture("note.txt","I babysit Tuesdays from 2 pm to 5 pm.");
    const one=fixture("first.csv","Date,Start,End\n2026-10-01,8 AM,10 AM","text/csv");
    const two=fixture("second.csv","Date,Start,End\n2026-10-17,8 AM,10 AM","text/csv");
    const bad=fixture("old.doc","old");
    await drop("#importStar",[one,two]);assert.match(await $("#importStatus").innerText(),/one STAR/);
    await drop("#importStar",[note]);assert.match(await $("#importStatus").innerText(),/STAR PDF/);
    await click("#addUnavailable");await drop("#importWork",[note]);assert(await $("#workReview").isHidden());
    await click(".remove-unavailable-group");
    for(const drag of [true,false]){
      await work([note,one,two,bad],drag);
      assert.match(await $("#reviewContent").innerText(),/save as DOCX/);
      assert.equal(await $(".review-row:not(.note-item)").count(),2);
      assert.deepEqual(await raw(),[["other",[2],[["14:00","17:00"]],"use"]]);
      await $(".target-job").last().selectOption({index:1});
      if(drag){await click("#cancelWork");assert.equal(await $("#schedules .job-summary").count(),0);}
      else {await confirm();assert.equal(await $("#schedules .job-summary").count(),2);await click("#undoWork");}
    }
    await work([note]);await p.fill(".note-item .u-end","16:45");await confirm();
    await work([{...note,name:"changed.txt"}]);assert.match(await $(".import-effect").innerText(),/1 duplicate skipped/);
    await confirm();assert.equal((await state()).rules[0].blocks[0].endMin,1005);
    await start();
    await click("#pasteNote summary");await p.fill("#noteText","I work Mondays 8 am to noon.");await click("#reviewNote");
    await confirm();
    const reported=fixture("shift.csv","Date,Reported Start,Reported End\n2026-10-05,9 AM,11 AM","text/csv");
    await work([reported]);await $(".target-job").selectOption({index:1});
    await $(".revision").selectOption("replace");await confirm();
    const ledger=(await state()).days.map(d=>d.workMin);
    assert.equal(ledger[8],120);assert.equal(ledger[1],240);
    await start();await work([reported]);await confirm();
    await work([fixture("shift.txt","I work Mondays 8 am to noon.")]);await $(".note-target").selectOption({index:1});
    await confirm();assert.deepEqual((await state()).days.map(d=>d.workMin),ledger);
    console.log("PASS upload layout, editor guard, picker/drop, mixed, repeated, correction, paste and reported shifts in either order");
    if(kit){
      await start();
      const pdf=fileFor(10,/\.pdf$/);
      await work([pdf],true);assert.match(await $("#reviewContent").innerText(),/STAR registration/);
      await click("#cancelWork");
      await p.setInputFiles("#scheduleFile",pdf);await click("#importReview .ghost");
      assert.equal(await p.evaluate(()=>document.activeElement.id),"importStar");
      await star(cases[0]);await star(cases[0],true);
      assert.equal(await $("#classList .class-item").count(),3);
      await start();await work([fileFor(12,/\.docx$/)]);await confirm();
      await drop("#importStar",[pdf]);await $(".import-confirm input").check();await click("#importReview .primary");
      assert.match(await $("#importReview [role=alert]").innerText(),/do not match/);
      await click("#importReview > .ghost");
      await start(2025,11);
      await work([fileFor("exceptions",/\.txt$/)]);
      const ambiguous=$(".note-choice").filter({has:p.locator('option:checked[value=""]')});
      assert.equal(await ambiguous.count(),3);
      for(let i=0;i<3;i++)await ambiguous.first().selectOption("exclude");
      await confirm();
      const fri=async d=>(await state()).days.find(day=>day.date==="2025-12-"+d).entries.map(b=>[b.startMin,b.endMin]);
      assert.deepEqual(await fri("05"),[[480,600],[960,1080]]);
      assert.deepEqual(await fri("12"),[[780,1020]]);
      await click('[data-date="2025-12-12"]');
      await $("#dayDetails").getByText("Restore regular hours").click();await click(".save-work");
      assert.deepEqual(await fri("12"),await fri("05"));
      console.log("PASS wrong section, mixed names, repeated STAR, December ambiguity, replacement and restore");
    }
  }
  async function images(){
    await start();
    const text="I babysit Tuesdays from 2 pm to 5 pm";
    const image=async (rotated,blank=false)=>Buffer.from(await p.evaluate(({text,rotated,blank})=>{
      const cv=document.createElement("canvas");
      cv.width=rotated?280:1500;cv.height=rotated?1500:280;
      const ctx=cv.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,cv.width,cv.height);
      if(rotated){ctx.translate(280,0);ctx.rotate(Math.PI/2);}
      ctx.font="65px Arial";ctx.fillStyle="black";
      if(!blank)ctx.fillText(text,55,165);
      return cv.toDataURL(rotated?"image/jpeg":"image/png",.98).split(",")[1];
    },{text,rotated,blank}),"base64");
    const native=await PDFDocument.create(),scan=await PDFDocument.create();
    native.addPage().drawText(text,{x:24,y:700,size:16});
    scan.addPage([750,140]).drawImage(await scan.embedPng(await image(false)),{x:0,y:0,width:750,height:140});
    const expected=[["other",[2],[["14:00","17:00"]],"use"]];
    for(const [i,f] of [fixture("note.pdf",await native.save(),"application/pdf"),
      fixture("scan.pdf",await scan.save(),"application/pdf"),fixture("rotated.jpg",await image(true),"image/jpeg"),
      fixture("unreadable.png",await image(false,true),"image/png")].entries()){
      await start();await work([f],i===2);
      const readings=await raw();
      console.log("Raw",f.name,JSON.stringify(readings));
      if(!i){assert.deepEqual(readings,expected);assert(!(await $(".recognized").isVisible()));}
      else{
        assert(await $(".recognized").isVisible());
        assert(await $("#workReview .primary").isDisabled());
        if(i<3)assert.deepEqual(readings,[expected[0].slice(0,3).concat("")]);
        await $(".recognized").fill("I babysit Tuesdays from 2 pm to 6 pm");
        await p.getByText("Re-read corrected text").click();
        await p.getByText("Re-read. Check all entries for this file again.").waitFor();
        await $(".note-choice").selectOption("use");
        assert.equal(await $(".note-item .u-end").inputValue(),"18:00");
      }
      await confirm();assert.equal((await state()).rules[0].kind,"other");
    }
    console.log("PASS native note, scanned note, rotated typed JPEG, blank image and corrected text");
  }
  async function relativeSchedules(){
    const sentence="I work Mon-Fri for 4 hours, 30 minutes after my last class of each day.";
    const student={id:"class",name:"Example Student",school:"Sample College"};
    const native=await PDFDocument.create();
    native.addPage().drawText(sentence,{x:30,y:650,size:12});
    const {CFB}=require("./lib/sheets/xlsx.full.min.js");
    const word=table=>{
      const zip=CFB.utils.cfb_new();
      const para=t=>"<p><r><t>"+t+"</t></r></p>";
      const body=table?"<tbl><tr><tc>"+para("Work")+"</tc><tc>"+para(sentence)+"</tc></tr></tbl>":para(sentence);
      CFB.utils.cfb_add(zip,"word/document.xml",Buffer.from("<document><body>"+body+"</body></document>"));
      return fixture("schedule.docx",CFB.write(zip,{type:"buffer",fileType:"zip"}),"application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    };
    const inputs=["typed","paste",fixture("schedule.txt",sentence),fixture("schedule.pdf",await native.save(),"application/pdf"),word(false),word(true)];
    const trigger=d=>'[data-trigger="2026-10-0'+d+'"]';
    const cell=d=>'[data-date="2026-10-0'+d+'"]';
    async function enterClasses(){
      await $(".c-code").fill("SCI 100");
      await $(".c-meets").check();
      for(const [day,a,b] of [[1,660,720],[1,540,600],[2,780,870],[3,600,705],[4,780,870]]){
        if(a!==660)await click(".add-meeting");
        const row=$(".meeting-row").last();
        await row.locator(".m-day").selectOption(String(day));
        await row.locator(".m-start").fill(clock(a));
        await row.locator(".m-end").fill(clock(b));
      }
      await click("#addClass");await $(".c-code").last().fill("ART 200");
    }
    async function begin(){
      await start();
      await p.fill("#name",student.name);await p.fill("#institution",student.school);
      await p.fill("#startDate","2026-10-04");await p.fill("#endDate","2026-10-10");
    }
    let reference;
    for(const input of inputs){
      await begin();await enterClasses();
      if(input==="paste"){
        await click("#howToBtn");await $(".guide-jump").nth(5).click();
        await $(".guide-info").nth(5).click();
        assert.match(await $("#guideDetails").innerText(),/Type or paste your schedule/);
      }
      if(typeof input==="string"){
        await click("#pasteNote summary");await $("#noteText").focus();
        if(input==="typed")await p.keyboard.type(sentence);
        else {
          await p.context().grantPermissions(["clipboard-write"],{origin:url});
          await p.evaluate(s=>navigator.clipboard.writeText(s),sentence);
          await p.keyboard.press("Control+v");
        }
        await click("#reviewNote");await $(".import-effect").waitFor();
        await click("#cancelWork");assert.equal(await $("#noteText").inputValue(),sentence);
        await click("#reviewNote");
      }else await work([input]);
      await $(".import-effect").waitFor();
      assert.match(await $(".rule-description").innerText(),/Monday through Friday.*30 minutes.*4 hours/);
      assert.match(await $(trigger(9)).innerText(),/no scheduled class on Friday/);
      assert(await $("#workReview .primary").isDisabled());
      await $(".reserve-gap").selectOption("yes");
      await $(".no-class").selectOption("skip");
      assert.match(await $(".import-effect").innerText(),/Work 16 h · Blocked 18 h/);
      if(input==="typed"){
        await $(".no-class").selectOption("hours");
        await $(".class-timing > .grid2 .answer-start").fill("08:00");
        await $(".class-timing > .grid2 .answer-end").fill("12:00");
        assert.match(await $(".import-effect").innerText(),/Work 20 h · Blocked 22 h/);
        await $(".reserve-gap").selectOption("no");
        assert.match(await $(".import-effect").innerText(),/Work 20 h · Blocked 20 h/);
        await $(".reserve-gap").selectOption("yes");await $(".no-class").selectOption("skip");
        for(const theme of ["system","light","dark"]){
          await p.evaluate(t=>{themeSelect.value=t;themeSelect.dispatchEvent(new Event("change"));},theme);
          for(const [width,zoom] of [[320,1],[390,1],[1440,2],[1440,1]]){
            await p.setViewportSize({width,height:900});
            await p.evaluate(z=>document.documentElement.style.zoom=z,zoom);
            assert(await $("#workReview").evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.getBoundingClientRect().right<=innerWidth+1),theme+" "+width+" "+zoom);
            if(output&&theme==="light"&&zoom===1)await p.screenshot({path:path.join(output,"review-"+width+".png")});
          }
        }
      }
      await confirm();assert.equal(await $("#noteText").inputValue(),"");
      const r=await state();
      const week=r.days.slice(8,13);
      assert.deepEqual(week.map(d=>d.entries.map(b=>[b.kind,b.startMin,b.endMin])),
        [720,870,705,870,null].map(t=>t?[["other",t,t+30],["work",t+30,t+270]]:[]));
      await click(cell(5));assert.match(await $("#dayDetails").innerText(),/Calculated.*12:30pm.*4:30pm.*SCI 100/);
      const downloaded=await forms(student,r,input==="typed"?"typed":null);
      if(reference)assert.deepEqual(downloaded,reference);
      reference=downloaded;
      if(input==="typed"){
        await $(".m-end").nth(2).fill("15:15");
        assert.equal((await state()).days[9].entries[1].startMin,945);
        await click(cell(6));await $("#dayDetails").getByText("Replace hours for this date").click();
        await p.fill("#workEditor .u-start","17:00");await p.fill("#workEditor .u-end","20:00");await click(".save-work");
        await $(".m-end").nth(2).fill("15:45");
        assert.deepEqual((await state()).days[9].entries.map(b=>[b.startMin,b.endMin]),[[1020,1200]]);
        await $("#dayDetails").getByText("Restore regular hours").click();await click(".save-work");
        assert.equal((await state()).days[9].entries[1].startMin,975);
        await work([inputs[2]]);await $(".reserve-gap").selectOption("yes");
        assert.match(await $(".import-effect").innerText(),/1 duplicate skipped/);await confirm();
        assert.equal((await state()).rules.length,1);
      }
    }
    await begin();await work([inputs[2]]);await $(".reserve-gap").selectOption("no");await confirm();
    assert.match(await $(cell(5)).innerText(),/Pending/);
    await click("#undoWork");assert.equal((await state()).rules.length,0);
    await work([inputs[2]]);await $(".reserve-gap").selectOption("no");await confirm();
    await enterClasses();assert.equal((await state()).days[8].workMin,240);
    await $("#schedules").getByText("Edit recurring schedule").click();
    await $("#workEditor .no-class").selectOption("skip");await click(".save-work");
    assert.equal((await state()).days[12].issues.length,0);
    await click("#pasteNote summary");await p.fill("#noteText",sentence);await click("#discardNote");
    assert.equal(await $("#noteText").inputValue(),"");
    await p.fill("#noteText",sentence);await p.reload();assert.equal(await $("#noteText").inputValue(),"");
    await begin();await enterClasses();await click("#addUnavailable");
    for(let i=1;i<=5;i++)await $("#workEditor .work-day").nth(i).check();
    await $(".time-method").selectOption("after");await p.fill(".class-duration","240");
    await p.fill(".class-delay","30");await $(".reserve-gap").selectOption("yes");
    await $(".no-class").selectOption("skip");await click(".save-work");
    assert.deepEqual(await forms(student,await state()),reference);
    const registration=async end=>{
      const pdf=await PDFDocument.create();
      pdf.addPage().drawText(["Example Student | Program","SCI 100: Science","Campus: Hilo",
        "When/Where: M (0900 to "+end+") / ROOM","Credits: 3","Start date: AUG 24 2026","End date: DEC 18 2026"].join("\n"),{x:36,y:740,size:14,lineHeight:22});
      await p.setInputFiles("#scheduleFile",fixture("registration.pdf",await pdf.save(),"application/pdf"));
      await $(".import-confirm input").check();
      if(end==="1145")await $(".star-match").selectOption("replace");
      await click("#importReview .primary");
    };
    await begin();await work([inputs[2]]);await $(".reserve-gap").selectOption("no");await confirm();
    await registration("1030");assert.equal((await state()).days[8].entries[0].startMin,660);
    await registration("1145");assert.equal((await state()).days[8].entries[0].startMin,735);
    assert.equal(await $("#classList .class-item").count(),1);
    assert.match(await $("#ruleChanges").innerText(),/2026-10-05/);
    await p.selectOption("#month","10");assert.match(await $("#calendar").innerText(),/Pending/);
    await p.selectOption("#month","9");assert.equal((await state()).days[8].entries[0].startMin,735);
    assert.match(await $("#scheduleNotices").innerText(),/pending/);
    const decline=async dialog=>{assert.match(dialog.message(),/provisional/);await dialog.dismiss();};
    p.removeAllListeners("dialog");p.once("dialog",decline);
    await click("#generate");assert.match(await $("#status").innerText(),/pending dates/);
    p.on("dialog",dialog=>dialog.accept());
    await begin();await enterClasses();await work([inputs[2]]);
    await $(".reserve-gap").selectOption("yes");
    await $(trigger(6)+" .date-answer").selectOption("hours");
    await $(trigger(6)+" .answer-start").fill("17:00");await $(trigger(6)+" .answer-end").fill("20:00");
    await $(trigger(9)+" .date-answer").selectOption("skip");await confirm();
    const corrected=await state();
    assert.deepEqual(corrected.days[9].entries.map(b=>[b.startMin,b.endMin]),[[1020,1200]]);
    assert.equal(corrected.days[12].skipped.length,1);
    await work([fixture("unclear.txt","I work four hours after class. I pick up my kids an hour after my last class.")]);
    assert.equal(await $(".note-choice").count(),2);assert(await $("#workReview .primary").isDisabled());
    assert.match(await $("#reviewContent").innerText(),/free again/);await click("#cancelWork");
    await begin();await enterClasses();await work([inputs[2]]);await $(".reserve-gap").selectOption("yes");
    await $(".no-class").selectOption("skip");await confirm();
    const reported=fixture("actual.csv","Date,Reported Start,Reported End\n2026-10-05,9 AM,11 AM","text/csv");
    await work([reported]);await $(".target-job").selectOption({index:1});
    await $(".revision").selectOption("replace");await confirm();
    const ledger=async()=>(await state()).days.map(d=>[d.workMin,d.blocked]);
    const actual=await ledger();assert.deepEqual(actual[8],[120,[{startMin:540,endMin:660}]]);
    await begin();await enterClasses();await work([reported]);await confirm();
    await work([inputs[2]]);await $(".reserve-gap").selectOption("yes");
    await $(".no-class").selectOption("skip");await $(".note-target").selectOption({index:1});await confirm();
    assert.deepEqual(await ledger(),actual);
    await begin();await enterClasses();
    const image=await p.evaluate(()=>{
      const canvas=document.createElement("canvas");canvas.width=1500;canvas.height=260;
      const context=canvas.getContext("2d");context.fillStyle="white";context.fillRect(0,0,1500,260);
      context.fillStyle="black";context.font="60px Arial";context.fillText("Work after class",55,160);
      return canvas.toDataURL().split(",")[1];
    });
    await work([fixture("schedule.png",Buffer.from(image,"base64"),"image/png")]);
    await $(".recognized").fill(sentence);await p.getByText("Re-read corrected text").click();
    await p.getByText("Re-read. Check all entries for this file again.").waitFor();
    await $(".reserve-gap").selectOption("yes");await $(".no-class").selectOption("skip");
    assert.equal(await $(".note-choice").inputValue(),"");
    await $(".note-choice").selectOption("use");await confirm();
    assert.deepEqual(await forms(student,await state()),reference);
    console.log("PASS class timing · typing, paste, TXT, native PDF, DOCX paragraph/table, manual, corrected OCR, reconciliation, calendar, pending, layout and 24 editable downloads");
  }
  await relativeSchedules();
  if(process.env.BTH_RELATIVE_ONLY){assert.deepEqual(errors,[]);return;}
  await uploads();
  await images();
  if(kit)for(const c of cases)await workflow(c);


  assert.deepEqual(errors,[]);
}
(async()=>{
  const {server,url}=await require("./_dev_server")();
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.BTH_BROWSER||"chrome"});
    await run(browser,url);
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
