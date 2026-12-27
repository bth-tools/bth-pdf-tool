import {readWork,previewPage} from "./import-reader.mjs?v=8.0.0";

// A file proposes a set of shifts per start date. Resolve against a draft
// ledger, including earlier files in this selection. Cancel drops the draft.
export function reconcile(W,rules,files,decisions) {
  const next=structuredClone(rules),questions=[];
  let duplicates=0;
  const key=b=>b.startMin+"-"+b.endMin;
  for(const file of files) {
    if(!file.id||!file.rows.length)continue;
    let job=next.find(r=>r.id===file.id);
    if(!job) {
      job={id:file.id,label:file.label,kind:"work",changes:{},dated:{}};
      next.push(job);
    }
    job.coverage??=[];
    const groups=new Map();
    for(const row of file.rows){
      if(!groups.has(row.date))groups.set(row.date,[]);
      const group=groups.get(row.date);
      if(group.some(b=>key(b)===key(row))){duplicates++;continue;}
      group.push(row);
    }
    const ranges=file.cover?[file.cover]:[...groups.keys()].map(date=>({from:date,until:date}));
    for(const range of ranges)if(!job.coverage.some(r=>r.from===range.from&&r.until===range.until))job.coverage.push(range);
    for(const [date,blocks] of groups) {
      const previous=W.actual(job,date);
      const same=b=>previous.some(p=>key(p)===key(b));
      const clean=blocks.filter(b=>!same(b));
      const incoming=blocks.map(b=>key(b)+b.source.type).sort();
      const existing=previous.map(b=>key(b)+(b.source?.type||"Manual")).sort();
      const exact=JSON.stringify(incoming)===JSON.stringify(existing);
      if(exact){duplicates+=blocks.length;continue;}
      const hasPrior=previous.length||job.changes[date]||job.dated[date]||job.corrected?.includes(date);
      const id=JSON.stringify([file.index,job.id,date,incoming,existing]);
      const choice=decisions.get(id);
      if(hasPrior) {
        questions.push({id,date,previous,blocks,job:job.label,choice});
        if(!choice||choice==="keep")continue;
      }
      if(choice==="add") {
        duplicates+=blocks.length-clean.length;
        if(clean.length)job.changes=W.correct(job,[date],"add",clean).changes;
      } else {
        // An explicit replacement is the entire day, even for split shifts.
        if(job.days?.length||job.changes[date]) job.changes=W.correct(job,[date],"replace",blocks).changes;
        else job.dated[date]=blocks;
      }
    }
    for(const date of file.corrected||[]) {
      job.corrected??=[];
      if(!job.corrected.includes(date))job.corrected.push(date);
    }
  }
  return {next,questions,duplicates};
}

export async function review(files,rules,cfg,ui) {
  const {el,button,note,field,clocks,select,span,times,hrs,newId,save,focus}=ui;
  const W=window.BTHWork,S=window.BTHSchedule,$=id=>document.getElementById(id);
  const dialog=$("workReview"),content=$("reviewContent"),progress=$("readProgress");
  const controller=new AbortController(),signal=controller.signal;
  function close() {
    controller.abort();dialog.close();content.replaceChildren();progress.textContent="";
    dialog.oncancel=$("cancelWork").onclick=null;
    $("importWork").focus();
  }
  $("cancelWork").onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.showModal();dialog.scrollTop=0;
  const sources=[];
  for(const [i,file] of files.entries()) {
    function status(s){if(!signal.aborted)progress.textContent=(i+1)+" of "+files.length+" · "+file.name+" · "+s;}
    status("Reading locally…");
    try {
      const result=await readWork(file,status,signal);
      sources.push({...result,file:file.name,original:file});
    } catch(e) {
      if(signal.aborted)return;
      const reason=e.name==="PasswordException"?"Unlock the PDF and retry.":"Use an unlocked, readable PDF, image, CSV or Excel copy (up to 30 MB), or enter the hours manually.";
      el(content,"p",file.name+" could not be read. "+reason,"class-error");
    }
    if(signal.aborted)return;
  }
  if(!sources.length){progress.textContent="No files could be used. Your schedules are unchanged.";return;}
  if(!Number.isInteger(cfg.year)){progress.textContent="Enter a valid report year and try again.";return;}
  progress.textContent="Check every date against the original. Shifts stay on their actual dates across report months.";
  const period=S.reportPeriod(cfg.year,cfg.month);
  const first=cfg.startDate||period.startISO,end=cfg.endDate||period.endISO;
  note(content,"FTW · "+period.startISO+" – "+period.endISO+" · Selected "+first+" – "+end);
  note(content,"Choose the same job for both halves of one schedule. Choose separate jobs for different employers. Blank days never cancel recurring shifts.");
  const flags=field(content,"Show only flagged rows","checkbox",false,"flags-only");
  const existing=rules.filter(r=>r.kind==="work");
  const decisions=new Map(),forms=[];
  const format=blocks=>blocks.map(b=>times(b)+" ("+(b.source?.type||"Manual")+")").join(", ")||"Day off";
  for(const [index,src] of sources.entries()) {
    const file=el(content,"section","","review-file");
    el(file,"h3",src.file);
    if(/\.(pdf|png|jpe?g|webp)$/i.test(src.file)) {
      const original=el(file,"details","","compare-source");
      el(original,"summary","Compare with original");
      const tools=el(original,"div","","work-actions");
      const pages=Array.from({length:src.pageCount},(_,i)=>[String(i+1),"Page "+(i+1)]);
      const page=select(tools,"Source page",pages,"1","source-page");
      page.parentNode.hidden=pages.length<2;
      const view=el(original,"div","","source-view");
      view.tabIndex=0;
      const message=note(view,"");
      const canvas=el(view,"canvas");
      canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Original document. Extracted rows follow.");
      const zoom=button(tools,"Enlarge",()=>{
        const large=canvas.classList.toggle("enlarged");
        zoom.textContent=large?"Fit width":"Enlarge";
      });
      let pending;
      function reset() {
        pending?.abort();
        canvas.width=canvas.height=0;
      }
      async function compare() {
        reset();
        if(!original.open||signal.aborted)return;
        pending=new AbortController();
        const active=pending.signal;
        message.textContent="Opening original locally…";
        try {
          await previewPage(src.original,Number(page.value),canvas,active);
          if(!active.aborted)message.textContent="";
        } catch {
          if(!active.aborted)message.textContent="Could not show the page. Check your original file.";
        }
      }
      signal.addEventListener("abort",reset,{once:true});
      original.ontoggle=page.onchange=compare;
    }
    const id=newId(), options=[["","Choose a job"],...existing.map(r=>[r.id,r.label+" · existing"]),
      ...forms.map(f=>[f.id,"New job from "+f.src.file]),[id,"New job for this file"]];
    const inputs=el(file,"div","","grid2");
    const target=select(inputs,"Apply shifts to",options,!index&&!existing.length?id:"","target-job");
    const label=field(inputs,"New job label","text",existing.length||index?"Work "+(existing.length+index+1):"Work","import-label");
    label.maxLength=48;
    const person=src.people.length?select(inputs,"Which employee are you?",[["","Select your name"],...src.people.map(p=>[p,p])],
      src.people.length===1?src.people[0]:"","employee"):null;
    const type=select(inputs,"Hours",["Unspecified","Scheduled","Reported"].map(t=>[t,t]),src.type,"source-kind");
    const summary=el(file,"p","","source-summary");
    const mismatch=field(file,"I checked the source total and accept this difference.","checkbox",false,"accept-difference");
    const list=el(file,"div"),rows=[];
    function add(raw) {
      const box=el(list,"div","","review-row");
      box.setAttribute("role","group");
      box.setAttribute("aria-label",raw.place+" · Shift "+(rows.length+1));
      note(box,raw.place+" · "+raw.type+" · "+(raw.source||"Manual entry"));
      if(raw.header) note(box,"Columns · "+raw.header);
      const details=el(box,"div","","work-actions");
      const date=field(details,"Shift date","date",raw.date,"shift-date");
      const choice=select(details,"Decision",[["","Needs review"],["use","Use shift"],["exclude","Exclude"]],
        raw.issues.length?"":"use","row-choice");
      const shift=clocks(box,raw);
      const issue=el(box,"p","","class-error");
      rows.push({raw,box,date,choice,shift,issue});
      return date;
    }
    src.rows.forEach(add);
    button(file,"Enter missing shift",()=>{
      flags.checked=false;
      const date=add({place:"Manual",type:"Manual",source:"",date:"",issues:["Check the added shift."]});
      update();focus(date);
    });
    forms.push({src,id,index,target,label,person,type,rows,summary,mismatch});
  }
  const compare=el(content,"div"),effect=el(content,"div","","import-effect");
  const error=el(content,"p","","class-error");error.setAttribute("role","alert");
  const apply=button(content,"Confirm work schedules",()=>{
    const draft=update();
    if(!draft)return;
    close();
    save(draft.next,"Work schedules confirmed. "+draft.duplicates+" duplicate shift(s) skipped.");
  },"primary");
  function totals(ledger) {
    const res=S.compute({...cfg,commitments:ledger});
    const work=Object.values(res.calendar).filter(d=>d.date>=first&&d.date<=end).reduce((s,d)=>s+d.workMin,0);
    return "Work "+hrs(work)+" · Attendance "+hrs(W.minutes(res.attendanceRows))+" · Study "+hrs(W.minutes(res.studyRows))+" · "+res.conflicts.length+" overlaps";
  }
  const before=totals(rules);
  function update() {
    let problem="",count=0,flagged=0;
    const proposals=[];
    for(const form of forms) {
      const {src,index,id,target,label,person,type,rows,summary,mismatch}=form;
      label.parentNode.hidden=target.value!==id;
      const job=forms.find(f=>f.id===target.value);
      if(job&&job.target.value!==job.id&&job!==form)problem="Select a job that is being created or choose an existing job.";
      if(person&&!person.value)problem="Select your employee name before applying.";
      const accepted=[],corrected=[];
      let pending=0;
      for(const {raw,box,date,choice,shift,issue} of rows) {
        const other=!!raw.person&&person?.value!==raw.person;
        const b=shift.read(),excluded=choice.value==="exclude";
        const valid=W.validDate(date.value)&&W.validBlock(b);
        const problems=[...raw.issues];
        if(!valid&&!excluded)problems.push("Check the date, both times and next-day setting.");
        if(b.endMin>=1440&&date.value)problems.push("Ends "+W.offset(date.value,1));
        if(date.value&&(date.value<first||date.value>end))problems.push("Outside selected dates. Retained for other reports.");
        const flag=!!raw.issues.length||!valid||!choice.value;
        box.hidden=other||flags.checked&&!flag;
        if(other)continue;
        if(flag)flagged++;
        box.classList.toggle("flag",flag);box.classList.toggle("excluded",excluded);
        issue.textContent=problems.join(" ");issue.hidden=!problems.length;
        if(excluded){if(raw.date)corrected.push(raw.date);continue;}
        if(!valid||!choice.value)pending++;
        if(!valid)continue;
        const edited=date.value!==raw.date||raw.startMin!==b.startMin||raw.endMin!==b.endMin;
        if(edited&&raw.date)corrected.push(raw.date);
        accepted.push({...b,date:date.value,source:{file:src.file,place:raw.place,
          type:type.value!==src.type?type.value:raw.type,edited}});
      }
      const minutes=W.minutes(accepted),dates=[...new Set(accepted.map(r=>r.date))].sort();
      const differing=src.control!=null&&minutes!==src.control&&accepted.length>0;
      mismatch.parentNode.hidden=!differing;
      if(pending)problem="Check the flagged rows. For each one, choose Use shift or Exclude.";
      if(differing&&!mismatch.checked)problem="Resolve or acknowledge the source total difference.";
      if(accepted.length&&(!target.value||job&&!job.label.value.trim()))problem="Choose a job for each file and name any new jobs.";
      summary.textContent=(src.cover?"Source period "+span(src.cover):"Only listed dates establish coverage")+
        " · "+dates.length+" workdays · "+accepted.length+" blocks · "+hrs(minutes)+
        (src.control!=null?" · Source total "+hrs(src.control):" · No source total")+
        (src.payroll?" · Visible rows "+hrs(src.visibleMin):"")+" · "+pending+" unresolved";
      if(dates.length) {
        const gaps=W.gaps(src.cover?[src.cover]:dates.map(d=>({from:d,until:d})),period.startISO,period.endISO);
        if(gaps.length)summary.textContent+=". This file lacks coverage for "+gaps.map(span).join(", ")+". Another pay period may be needed.";
      }
      count+=accepted.length;
      proposals.push({id:target.value,label:job?.label.value.trim(),index,cover:src.cover,rows:accepted,corrected});
    }
    const draft=reconcile(W,rules,proposals,decisions);
    compare.replaceChildren();
    for(const q of draft.questions) {
      const box=el(compare,"div","","class-error");
      el(box,"strong",q.job+" · "+q.date);
      el(box,"div","Current · "+format(q.previous));
      el(box,"div","Incoming · "+format(q.blocks));
      const pick=select(box,"Resolve this date",[["","Choose"],["keep","Keep current"],["replace","Replace all current shifts"],["add","Add only new shifts"]],q.choice||"","revision");
      pick.onchange=()=>{
        const i=[...compare.querySelectorAll(".revision")].indexOf(pick);
        decisions.set(q.id,pick.value);update();
        compare.querySelectorAll(".revision")[i]?.focus({preventScroll:true});
      };
      if(!q.choice)problem="Resolve each difference before confirming.";
    }
    if(!count)problem=problem||"No shifts selected.";
    effect.replaceChildren();
    note(effect,flagged+" flagged · "+draft.duplicates+" duplicates skipped");
    note(effect,"Selected dates before · "+before);
    note(effect,"Proposed · "+totals(draft.next));
    for(const job of draft.next) {
      if(!job.coverage?.length)continue;
      const gaps=W.gaps(job.coverage,period.startISO,period.endISO);
      note(effect,job.label+" · "+(gaps.length?"Still missing source coverage for "+gaps.map(span).join(", ")+". Check for another file.":"Sources cover this FTW period."));
    }
    error.hidden=!problem;error.textContent=problem;apply.disabled=!!problem;
    return problem?null:draft;
  }
  content.oninput=e=>{
    if(e.target.classList.contains("revision"))return;
    const file=e.target.closest(".review-file");
    if(file&&!e.target.classList.contains("accept-difference"))file.querySelector(".accept-difference").checked=false;
    update();
  };
  signal.addEventListener("abort",()=>{content.oninput=null;});
  update();
}
