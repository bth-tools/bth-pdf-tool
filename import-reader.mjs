/* Shared local-only reader. File contents never go into URLs or logs. */
let loading;
async function recognizer() {
  if (!window.Tesseract) {
    loading ??= new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="lib/ocr/tesseract.min.js";
      script.onload=resolve;
      script.onerror=()=>{loading=null;reject(Error("Could not load local recognition. Reload and retry."));};
      document.head.appendChild(script);
    });
    await loading;
  }
  const asset=path=>new URL("./lib/ocr/"+path,import.meta.url).href;
  return window.Tesseract.createWorker("eng",1,{workerPath:asset("worker.min.js"),
    corePath:asset(""),langPath:asset("").slice(0,-1),cacheMethod:"none",workerBlobURL:false,
    errorHandler:()=>{}});
}
function surface(width,height) {
  const c=document.createElement("canvas");
  c.width=Math.ceil(width); c.height=Math.ceil(height);
  return c;
}
async function scan(image,getWorker,signal,status) {
  const worker=await getWorker();
  let best,score=-1;
  for (const angle of [0,90,270,180]) {
    signal.throwIfAborted();
    if(angle) status("Checking page orientation on this device…");
    const swap=angle%180;
    const c=surface(swap?image.height:image.width,swap?image.width:image.height);
    const ctx=c.getContext("2d");
    ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height);
    ctx.translate(c.width/2,c.height/2);ctx.rotate(angle*Math.PI/180);
    ctx.drawImage(image,-image.width/2,-image.height/2);
    let abort;
    const canceled=new Promise((_,reject)=>{
      abort=()=>reject(signal.reason);
      signal.addEventListener("abort",abort,{once:true});
    });
    const {data}=await Promise.race([worker.recognize(c),canceled]).finally(()=>signal.removeEventListener("abort",abort));
    c.width=0;
    const hits=(data.text.match(/\d{1,4}[\/:-]\d{1,2}|start|when\/where|credits|hours/gi)||[]).length;
    const words=(data.text.match(/\b(?:am|pm|work|from|until|study|to|childcare|[a-z]+days?)\b/gi)||[]).length;
    const quality=hits*10+words*8+data.confidence;
    if(quality>score){best=data.text;score=quality;}
    if(hits>=3&&data.confidence>=75) break;
  }
  return {text:best||"",ocr:true};
}

// Restore row order even for column-major PDF text streams. Wide gaps
// preserve column boundaries for rosters and paired Start/Stop headings.
function table(items) {
  const lines=[];
  for (const item of items.filter(i=>i.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])) {
    const [, , , ,x,y]=item.transform;
    if(!lines.length||lines.at(-1).y-y>Math.max(2,item.height*.4)) lines.push({y,parts:[]});
    lines.at(-1).parts.push({x,end:x+item.width,str:item.str.trim(),h:item.height});
  }
  return lines.map(line=>{
    let end=null,t="";
    for(const p of line.parts.sort((a,b)=>a.x-b.x)) {
      if(end!==null) t+=p.x-end>p.h*.85?"\t":" ";
      t+=p.str;end=p.end;
    }
    return t;
  }).join("\n");
}

async function pagesOf(file,status,signal,star) {
  let worker,task,bitmap;
  const pages=[];
  async function recognize(canvas) {
    try {return await scan(canvas,getWorker,signal,status);}
    catch(e) {
      if(star||signal.aborted)throw e;
      // Preserve the page in review even when the local engine cannot run.
      return {text:"",ocr:true};
    }
  }
  async function getWorker() {
    worker??=await recognizer();
    signal.throwIfAborted();
    return worker;
  }
  let renderTask;
  const stop=()=>{worker?.terminate();worker=null;renderTask?.cancel();};
  signal.addEventListener("abort",stop,{once:true});
  try {
    if(file.size>30*1024*1024) throw Error("Use a file smaller than 30 MB.");
    if(!star && /\.(jpe?g|png|webp)$/i.test(file.name)) {
      status("Reading image locally…");
      bitmap=await createImageBitmap(file);
      const scale=Math.min(3,2600/Math.max(bitmap.width,bitmap.height));
      const c=surface(bitmap.width*scale,bitmap.height*scale);
      c.getContext("2d").drawImage(bitmap,0,0,c.width,c.height);
      return [{...await recognize(c),place:"Image"}];
    }
    const pdfjs=await import("./lib/pdfjs/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc=new URL("./lib/pdfjs/pdf.worker.mjs",import.meta.url).href;
    task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,verbosity:0});
    const pdf=await task.promise;
    if(pdf.numPages>(star?12:60)) throw Error("Split this document into fewer pages.");
    let payroll=false;
    for(let i=1;i<=pdf.numPages;i++){
      signal.throwIfAborted();
      status("Reading page "+i+" of "+pdf.numPages+"…");
      const page=await pdf.getPage(i);
      const {items}=await page.getTextContent().catch(()=>({items:[]}));
      const text=star?items.map(item=>item.str+(item.hasEOL?"\n":" ")).join(""):table(items);
      const damaged=/\uFFFD|\b(?:date|start)\b[\s\S]*\b(?:end|stop)\b/i.test(text)&&
        (!/\d[/:.-]\d/.test(text)||/\uFFFD/.test(text));
      const nativeNote=!damaged && !/\uFFFD/.test(text) &&
        /\b(?:work|shift|study|commute|babysit|appointment|childcare|[a-z]+days?|noon|\d+\s*[ap]\.?m)\b/i.test(text);
      const usable=star?text.replace(/\s/g,"").length>=80&&!/\uFFFD/.test(text):nativeNote||!damaged&&
        /\d[\/.-]\d|start|end|hours|period|shift|monday/i.test(text)&&!/\uFFFD/.test(text)&&
        (/\d:\d\d|total|period|start|stop/i.test(text)||text.length>100);
      const admin=payroll&&/approval|processed|timesheet log|history/i.test(text)&&!/daily work hours|date\s+start/i.test(text);
      let result={text,ocr:false};
      if(!usable&&!admin) {
        status("Recognizing page "+i+" locally…");
        const view=page.getViewport({scale:Math.min(3,3400/Math.max(...page.view.map(Math.abs)))});
        const c=surface(view.width,view.height);
        signal.throwIfAborted();
        renderTask=page.render({canvasContext:c.getContext("2d"),viewport:view});
        await renderTask.promise;renderTask=null;
        result=await recognize(c);
        c.width=0;
      }
      payroll ||= /daily work hours/i.test(result.text);
      pages.push({...result,place:"Page "+i});
      page.cleanup();
    }
    return pages;
  } finally {
    signal.removeEventListener("abort",stop);
    bitmap?.close();
    if(worker) await worker.terminate();
    if(task) await task.destroy();
  }
}

export async function readSchedule(file,status,signal=new AbortController().signal) {
  return window.BTHImport.parse(await pagesOf(file,status,signal,true));
}

function workbook(data,signal) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker(new URL("./sheet-reader.js?v=8.1.0",import.meta.url));
    const fail=()=>finish(null);
    const timer=setTimeout(fail,30000);
    function finish(value) {
      clearTimeout(timer);worker.terminate();
      signal.removeEventListener("abort",fail);
      if(value?.length) resolve(value);
      else reject(Error("Cannot read workbook. Export a smaller, unlocked values-only copy."));
    }
    signal.addEventListener("abort",fail,{once:true});
    worker.onmessage=e=>finish(e.data);
    worker.onerror=fail;
    worker.postMessage(data,[data]);
  });
}
function guidance(message) {
  return Object.assign(Error(),{guidance:message});
}
export async function interpret(pages,format) {
  const {parseWork}=await import("./work-import.mjs?v=8.1.0");
  const text=pages.map(p=>p.text??p.rows.map(r=>r.join("\t")).join("\n")).join("\n");
  if(/my pathway registration|when\s*\/\s*where\s*:/i.test(text)&&/credits\s*:|campus\s*:|crn\s*:/i.test(text))
    throw guidance("This looks like a STAR registration. Use Import a STAR schedule instead.");
  const table=/daily\s+work\s+hours|(?:pay|work) period|\bdate\b.{0,50}\b(?:hours|start|end|stop|clock|in)\b|(?:staff|employee|name)\s+.*(?:mon|\d{4}-)/i.test(text);
  const prose=/\b(?:I|my|work|working|shift|appointment|appt|family|commut\w*|study|pickup|childcare|babysit\w*|unavailable|[a-z]+days?)\b/i.test(text);
  const base={pages,pageCount:pages.length,format};
  if(format==="sheet" || format!=="note" && (table || !prose && /\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}\/\d{1,2}\/\d{4}/.test(text))) {
    const owner=text.match(/^(?:student|employee)(?: name)?\s*:\s*([^\n\t]+)/im)?.[1];
    return {...base,...parseWork(pages),names:owner?[owner]:[]};
  }
  if(text.length>60000)throw guidance("Split long notes into shorter files of up to 60,000 characters.");
  const {parseNote}=await import("./note-import.mjs?v=8.1.0");
  const lines=pages.flatMap(p=>(p.text.trim()?p.text.trim().split(/\r?\n/).filter(t=>t.trim()):[""]).map((text,i)=>({...p,text,place:p.place+(p.text.includes("\n")?" · line "+(i+1):"")})));
  let parsed;
  try {parsed=parseNote(lines,window.BTHWork);}
  catch {throw guidance("Split long notes or paragraphs into smaller pieces, or paste just the schedule.");}
  if(!parsed.items.length)parsed.items.push({place:"Note",kind:"other",issues:["No readable details. Enter the missing dates and times."]});
  return {...base,...parsed};
}

export async function readWork(file,status,signal) {
  const {csv}=await import("./work-import.mjs?v=8.1.0");
  signal.throwIfAborted();
  if(file.size>30*1024*1024) throw guidance("Split files larger than 30 MB.");
  let pages,format="sheet";
  if(/\.csv$/i.test(file.name)) pages=[{place:"CSV",rows:csv(await file.text())}];
  else if(/\.xlsx?$/i.test(file.name)) pages=await workbook(await file.arrayBuffer(),signal);
  else if(/\.(pdf|jpe?g|png|webp)$/i.test(file.name)) {
    pages=await pagesOf(file,status,signal,false);format="scan";
  } else if(/\.docx$/i.test(file.name)) {
    format="note";
    try {
      const {wordNote}=await import("./word-note.mjs?v=8.1.0");
      pages=await wordNote(file,signal);
    } catch {throw guidance("Try a smaller unlocked DOCX, save as UTF-8 TXT, or paste the note.");}
  } else if(/\.txt$/i.test(file.name)) {
    format="note";
    try {pages=[{place:"Text",text:new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer())}];}
    catch {throw guidance("Save as UTF-8 text or paste the note.");}
  } else if(/\.doc$/i.test(file.name))throw guidance("Open the old Word file and save as DOCX or UTF-8 TXT.");
  else throw guidance("Use PDF, JPEG, PNG, WebP, CSV, XLSX, XLS, DOCX or UTF-8 TXT.");
  signal.throwIfAborted();
  return interpret(pages,format);
}

// Render on demand without embedding a document viewer, annotations or links.
// A closed comparison releases the canvas and its backing bitmap.
export async function previewPage(file,pageNumber,canvas,signal) {
  const context=canvas.getContext("2d");
  if(/\.pdf$/i.test(file.name)) {
    const pdfjs=await import("./lib/pdfjs/pdf.mjs");
    const data=new Uint8Array(await file.arrayBuffer());
    signal.throwIfAborted();
    const task=pdfjs.getDocument({data,isEvalSupported:false,verbosity:0});
    let renderTask;
    const stop=()=>renderTask?.cancel();
    signal.addEventListener("abort",stop,{once:true});
    try {
      const doc=await task.promise,page=await doc.getPage(pageNumber);
      signal.throwIfAborted();
      const base=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(3,2600/Math.max(base.width,base.height))});
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      renderTask=page.render({canvasContext:context,viewport});
      await renderTask.promise;
    } finally {
      signal.removeEventListener("abort",stop);
      await task.destroy();
    }
  } else {
    const bitmap=await createImageBitmap(file);
    try {
      signal.throwIfAborted();
      const scale=Math.min(1,3000/Math.max(bitmap.width,bitmap.height));
      canvas.width=bitmap.width*scale;canvas.height=bitmap.height*scale;
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    } finally {bitmap.close();}
  }
}
