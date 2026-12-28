import {readWork,previewPage,interpret} from "./import-reader.mjs?v=8.2.0";

import {noteEditor,mergeNotes} from "./note-review.mjs?v=8.2.0";

const countLabel=(n,word)=>n+" "+word+(n===1?"":"s");

// A file proposes a set of shifts per start date. Resolve against a draft
// ledger, including earlier files in this selection. Cancel drops the draft.
export function reconcile(W,rules,files,decisions,fixedAt) {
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
    job.dated??={};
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
      const previous=W.plan(job,date,fixedAt?.(date)).blocks;
      const same=b=>previous.some(p=>key(p)===key(b));
      const clean=blocks.filter(b=>!same(b));
      const incoming=blocks.map(b=>key(b)+b.source.type).sort();
      const existing=previous.map(b=>key(b)+(b.source?.type||"Manual")).sort();
      const exact=JSON.stringify(incoming)===JSON.stringify(existing);
      if(exact){duplicates+=blocks.length;continue;}
      const hasPrior=previous.length||job.relative&&W.applies(job,date)||job.changes[date]||job.dated[date]||job.corrected?.includes(date);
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
  function close(applied=false) {
    if(applied)ui.clearDraft();
    controller.abort();dialog.close();content.replaceChildren();progress.textContent="";
    dialog.oncancel=$("cancelWork").onclick=null;
    ui.finish(applied?"":"Import canceled. Your schedules are unchanged.");
  }
  $("cancelWork").onclick=()=>close();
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
      const reason=e.guidance||(e.name==="PasswordException"?"Unlock the PDF and retry.":"Try a smaller unlocked file, paste the note or enter the hours manually.");
      el(content,"p",file.name+" could not be read. "+reason,"class-error");
    }
    if(signal.aborted)return;
  }
  if(!sources.length){progress.textContent="No files could be used. Your schedules are unchanged.";return;}
  if(!Number.isInteger(cfg.year)){progress.textContent="Enter a valid report year and try again.";return;}
  progress.textContent="Check every date against the original. Repeating entries apply across reports unless you limit the dates.";
  const period=S.reportPeriod(cfg.year,cfg.month);
  const first=cfg.startDate||period.startISO,end=cfg.endDate||period.endISO;
  note(content,"FTW · "+period.startISO+" – "+period.endISO+" · Selected "+first+" – "+end);
  const hasSheets=sources.some(src=>!src.items);
  if(hasSheets)note(content,"Choose the same job for both halves of one schedule. Choose separate jobs for different employers. Blank days never cancel recurring shifts.");
  const flags=field(content,"Show only flagged rows","checkbox",false,"flags-only");
  flags.parentNode.hidden=!hasSheets;
  const noteForms=[];
  const existing=rules.filter(r=>r.kind==="work");
  const decisions=new Map(),forms=[];
  const format=blocks=>blocks.map(b=>times(b)+" ("+(b.source?.type||"Manual")+")").join(", ")||"Day off";
  for(const src of sources) {
    const index=sources.indexOf(src);
    const file=el(content,"section","","review-file");
    el(file,"h3",src.file);
    if(/\.(pdf|png|jpe?g|webp)$/i.test(src.file)) {
      const original=el(file,"details","","compare-source");
      el(original,"summary","Compare with original");
      const tools=el(original,"div","","work-actions");
      const pages=Array.from({length:src.pageCount},(_,i)=>[String(i+1),"Page "+(i+1)]);
      const page=select(tools,"Source page",pages,"1","source-page");
      page.parentNode.hidden=pages.length<2;
      const pair=el(original,"div","","source-pair");
      const view=el(pair,"div","","source-view");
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
      const recognized=src.pages.some(p=>p.ocr);
      const corrections=src.pages.map(p=>p.text);
      const edit=el(pair,"div");
      const wrap=el(edit,"label","Recognized text · check against the original");
      const area=el(wrap,"textarea","","recognized");
      area.rows=9;area.spellcheck=false;area.autocomplete="off";
      const notice=note(edit,"");
      function pageChanged(){
        const i=Number(page.value)-1;
        edit.hidden=!src.pages[i].ocr;
        area.value=corrections[i];
      }
      area.oninput=()=>{
        corrections[Number(page.value)-1]=area.value;
        src.dirty=true;
      };
      const reread=button(edit,"Re-read corrected text",async()=>{
        const changed=src.pages.map((p,i)=>({...p,text:corrections[i]}));
        reread.disabled=area.disabled=true;
        try{
          const next=await interpret(changed,src.format);
          if(signal.aborted)return;
          replaceSource(next);
          src.dirty=false;notice.textContent="Re-read. Check all entries for this file again.";update();
        }catch(e){notice.textContent=e.guidance||"Could not interpret this text. Check it or enter details manually.";}
        finally{reread.disabled=area.disabled=false;}
      });
      pageChanged();
      original.ontoggle=compare;
      page.onchange=()=>{pageChanged();compare();};
      if(recognized && src.items){
        page.value=String(src.pages.findIndex(p=>p.ocr)+1);
        pageChanged();original.open=true;
      }
    }
    const id=newId(),noteHost=el(file,"div");
    function replaceSource(next) {
      const previous=forms.findIndex(f=>f.src===src);
      if(previous>=0)forms.splice(previous,1);
      if(noteForms.includes(src))noteForms.splice(noteForms.indexOf(src),1);
      noteHost.replaceChildren();
      delete src.items;delete src.rows;delete src.noteRows;
      Object.assign(src,next);
      if(src.items){
        noteForms.push(src);
        src.noteRows=noteEditor(noteHost,src,ui,update);
        return;
      }
      renderSheet();
    }
    function renderSheet() {
      const options=[["","Choose a job"],...existing.map(r=>[r.id,r.label+" · existing"]),
        ...forms.filter(f=>f.index<index).map(f=>[f.id,"New job from "+f.src.file]),[id,"New job for this file"]];
      const inputs=el(noteHost,"div","","grid2");
      const target=select(inputs,"Apply shifts to",options,!forms.length&&!existing.length?id:"","target-job");
      const label=field(inputs,"New job label","text",existing.length||forms.length?"Work "+(existing.length+index+1):"Work","import-label");
      label.maxLength=48;
      const person=src.people.length?select(inputs,"Which employee are you?",[["","Select your name"],...src.people.map(p=>[p,p])],
        src.people.length===1?src.people[0]:"","employee"):null;
      const type=select(inputs,"Hours",["Unspecified","Scheduled","Reported"].map(t=>[t,t]),src.type,"source-kind");
      const summary=el(noteHost,"p","","source-summary");
      const mismatch=field(noteHost,"I checked the source total and accept this difference.","checkbox",false,"accept-difference");
      const list=el(noteHost,"div"),rows=[];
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
      button(noteHost,"Enter missing shift",()=>{
        flags.checked=false;
        const date=add({place:"Manual",type:"Manual",source:"",date:"",issues:["Check the added shift."]});
        update();focus(date);
      });
      forms.push({src,id,index,target,label,person,type,rows,summary,mismatch});
    }
    replaceSource({...src});
  }
  const compare=el(content,"div"),effect=el(content,"div","","import-effect");
  const error=el(content,"p","","class-error");error.setAttribute("role","alert");
  const verified=field(content,"I checked the note, including the dates and scope of repeating entries.","checkbox",false,"verify-note");
  const apply=button(content,"Confirm selected commitments",()=>{
    const draft=update();
    if(!draft)return;
    close(true);
    if(JSON.stringify(draft.next)===JSON.stringify(rules)){
      $("workStatus").textContent="Already included. Your schedules and corrections are unchanged.";
      return;
    }
    save(draft.next,"Commitments confirmed. "+draft.duplicates+(draft.duplicates===1?" duplicate skipped.":" duplicates skipped."));
  },"primary");
  function totals(ledger) {
    const res=S.compute({...cfg,commitments:ledger});
    const days=Object.values(res.calendar||W.resolve(ledger,first,end)).filter(d=>d.date>=first&&d.date<=end);
    const work=days.reduce((s,d)=>s+d.workMin,0);
    const blocked=W.minutes(days.flatMap(d=>d.blocked));
    if(res.error)return "Work "+hrs(work)+" · Blocked "+hrs(blocked)+" · Check classes to preview attendance.";
    return "Work "+hrs(work)+" · Blocked "+hrs(blocked)+" · Attendance "+hrs(W.minutes(res.attendanceRows))+" · Study "+hrs(W.minutes(res.studyRows))+" · "+countLabel(res.conflicts.length,"overlap")+
      res.conflicts.map(c=>" · "+c.date+" "+c.meeting.code+" / "+c.entry.label+" "+c.minutes+" min").join("");
  }
  const before=totals(rules);
  function update() {
    let problem="",count=0,flagged=0;
    const proposals=[];
    const identities=[cfg.name,...rules.map(r=>r.owner),...sources.flatMap(src=>src.names||[])];
    for(const form of forms) {
      const {src,index,id,target,label,person,type,rows,summary,mismatch}=form;
      label.parentNode.hidden=target.value!==id;
      const job=forms.find(f=>f.id===target.value);
      if(target.value&&!job&&!existing.some(x=>x.id===target.value))problem="Choose a schedule again after re-reading.";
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
      if(person?.value && accepted.length)identities.push(person.value);
      const minutes=W.minutes(accepted),dates=[...new Set(accepted.map(r=>r.date))].sort();
      const differing=src.control!=null&&minutes!==src.control&&accepted.length>0;
      mismatch.parentNode.hidden=!differing;
      if(pending)problem="Check the flagged rows. For each one, choose Use shift or Exclude.";
      if(differing&&!mismatch.checked)problem="Resolve or acknowledge the source total difference.";
      if(accepted.length&&(!target.value||job&&!job.label.value.trim()))problem="Choose a job for each file and name any new jobs.";
      summary.textContent=(src.cover?"Source period "+span(src.cover):"Only listed dates establish coverage")+
        " · "+countLabel(dates.length,"workday")+" · "+countLabel(accepted.length,"block")+" · "+hrs(minutes)+
        (src.control!=null?" · Source total "+hrs(src.control):" · No source total")+
        (src.payroll?" · Visible rows "+hrs(src.visibleMin):"")+" · "+pending+" unresolved";
      if(dates.length) {
        const gaps=W.gaps(src.cover?[src.cover]:dates.map(d=>({from:d,until:d})),period.startISO,period.endISO);
        if(gaps.length)summary.textContent+=". This file lacks coverage for "+gaps.map(span).join(", ")+". Another pay period may be needed.";
      }
      count+=accepted.length;
      proposals.push({id:target.value,label:job?.label.value.trim(),index,cover:src.cover,rows:accepted,corrected});
    }
    const draft=reconcile(W,rules,proposals,decisions,ui.fixed);
    const merged=mergeNotes(W,draft,noteForms.flatMap(src=>src.noteRows),ui,first,end);
    count+=merged.count;
    if(merged.problem)problem=merged.problem;
    const names=[...new Set(identities.map(W.identity).filter(Boolean))];
    if(names.length>1)problem="Different student names found. Check the STAR registration, selected employee and notes. Import one student at a time.";
    if(names.length===1)for(const item of draft.next)item.owner??=names[0];
    if(sources.some(s=>s.dirty))problem="Re-read your corrected text before confirming.";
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
    if(!count)problem=problem||"No commitments selected.";
    effect.replaceChildren();
    flagged+=noteForms.flatMap(src=>src.noteRows).filter(r=>!r.choice.value).length;
    note(effect,flagged+" flagged · "+countLabel(draft.duplicates,"duplicate")+" skipped");
    note(effect,"Selected dates before · "+before);
    note(effect,"Proposed · "+totals(draft.next));
    // Include the final dates after attaching actual hours and corrections,
    // even if the recurring rule came from a different file or an earlier edit.
    for(const job of draft.next.filter(r=>r.relative)){
      const changes=[];
      for(const date of W.range(period.startISO,period.endISO)){
        if(date<first||date>end)continue;
        const plan=W.plan(job,date,ui.fixed(date));
        if(plan.pending||plan.skipped||plan.fallback||plan.override||job.changes[date]){
          const hours=plan.blocks.map(b=>ui.describe(b,date)).join(", ");
          changes.push(date+" · "+(plan.pending?"Pending · "+plan.pending:hours||"No shift")+
            (plan.pending&&hours?" · "+hours:""));
        }
      }
      if(changes.length){
        const details=el(effect,"details");
        el(details,"summary",job.label+" · Check exceptions and days without a class ("+changes.length+")");
        changes.forEach(line=>note(details,line));
      }
    }
    for(const job of draft.next) {
      if(!job.coverage?.length)continue;
      const gaps=W.gaps(job.coverage,period.startISO,period.endISO);
      note(effect,job.label+" · "+(gaps.length?"Still missing source coverage for "+gaps.map(span).join(", ")+". Check for another file.":"Sources cover this FTW period."));
    }
    verified.parentNode.hidden=!noteForms.length;
    flags.parentNode.hidden=!forms.length;
    if(noteForms.length&&!verified.checked&&!problem)problem="Check the note and confirm the dates above.";
    error.hidden=!problem;error.textContent=problem;apply.disabled=!!problem;
    return problem?null:draft;
  }
  content.oninput=e=>{
    if(e.target.classList.contains("revision"))return;
    if(e.target!==verified)verified.checked=false;
    const file=e.target.closest(".review-file");
    const check=file?.querySelector(".accept-difference");
    if(check&&check!==e.target)check.checked=false;
    update();
  };
  signal.addEventListener("abort",()=>{content.oninput=null;});
  update();
}
