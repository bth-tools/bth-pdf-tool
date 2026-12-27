// Only structured times and recurrence take part in matching. No source text.
function signature(p) {
  const intervals=(p.blocks||[]).map(b=>[b.startMin,b.endMin]).sort();
  return JSON.stringify([p.kind,p.days||[],p.dates||[],p.from||"",p.until||"",p.anchor||"",intervals,p.mode||""]);
}

export function noteEditor(host,src,ui,update) {
  const {el,field,note,button,select,clocks,datesPicker,newId,focus}=ui;
  const groups=new Map(),rows=[];
  const headings={
    work:"Work",other:"Other commitments",uncertain:"Needs clarification",
    study:"Study preferences and availability",course:"Course review",context:"Other text · no time added"
  };
  for(const [key,title] of Object.entries(headings)){
    const group=el(host,key==="context"?"details":"section");
    group.hidden=true;
    el(group,key==="context"?"summary":"h4",title);
    if(key==="study")note(group,"Use the preferred study times under each class. Leave hours blank for automatic allocation.");
    if(key==="course")note(group,"Check STAR and any approval or dates separately. These hours will not be added.");
    groups.set(key,group);
  }
  function add(raw) {
    const editable=["work","other"].includes(raw.kind);
    const group=groups.get(editable&&(raw.issues.length||raw.ocr)?"uncertain":raw.kind);
    group.hidden=false;
    const box=el(group,"div","",editable?"review-row note-item":"note-info");
    note(box,raw.place+" · "+(raw.ocr?"Verify recognized text · ":"")+(raw.excerpt||"Manual entry"));
    if(!editable){
      if(raw.ocr)el(box,"strong","Check this reading against the image.");
      return;
    }
    if(raw.issues.length)el(box,"p",raw.issues.join(" "),"class-error");
    const fields=el(box,"div","","grid2");
    const choice=select(fields,"Decision",[["","Check details"],["use","Use"],["exclude","Exclude"]],
      raw.issues.length||raw.ocr?"":"use","note-choice");
    const kind=select(fields,"Type",[["work","Work"],["other","Other commitment"]],raw.kind,"note-kind");
    const label=field(fields,"Short label","text",raw.label||"Other","note-label");
    label.maxLength=48;
    const repeat=select(fields,"Repeat",[["weekly","Every week"],["alternate","Every other week"],["dates","Specific dates"]],
      raw.dates?.length || !raw.days?.length && !raw.alternate?"dates":raw.alternate?"alternate":"weekly","note-repeat");
    const series=el(box,"div");
    const week=el(series,"fieldset");
    el(week,"legend","Days");
    const checks=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d,i)=>field(week,d,"checkbox",raw.days?.includes(i)||false,"work-day"));
    const bounds=el(series,"div","","grid2");
    const from=field(bounds,"First date (optional)","date",raw.from,"series-from");
    const until=field(bounds,"Last date (optional)","date",raw.until,"series-until");
    const anchor=field(bounds,"Date in an active week","date",raw.anchor,"anchor");
    const specific=el(box,"div");
    const getDates=datesPicker(specific,raw.dates);
    const mode=select(specific,"On these dates",[["","Separate commitment"],["add","Add hours to a schedule"],
      ["replace","Replace all hours for this schedule"],["off","Day off"]],raw.mode||"","note-mode");
    const target=select(box,"Which schedule?",[],"","note-target");
    const list=el(box,"div"),shifts=[];
    function addTime(block){
      const shift=clocks(list,block);
      shifts.push(shift);
      button(shift.row,"Remove block",()=>{
        shifts.splice(shifts.indexOf(shift),1);shift.row.remove();plus.focus();update();
      });
      return shift;
    }
    const plus=button(list,"Add time block",()=>{addTime().start.focus();update();});
    (raw.blocks?.length?raw.blocks:[{}]).forEach(addTime);
    const desc=note(box,"");
    const id=newId(), key=signature(raw);
    function read(W){
      const dated=repeat.value==="dates";
      series.hidden=dated;specific.hidden=!dated;
      anchor.parentNode.hidden=repeat.value!=="alternate";
      list.hidden=dated&&mode.value==="off";
      const value={id,kind:kind.value,label:label.value.trim()||(kind.value==="work"?"Work":"Other"),
        mode:dated?mode.value:"",blocks:list.hidden?[]:shifts.map(s=>s.read()),key:raw.issues.length?null:key};
      if(dated)value.dates=getDates();
      else {
        value.days=checks.flatMap((n,d)=>n.checked?[d]:[]);
        value.from=from.value;value.until=until.value;
        value.anchor=repeat.value==="alternate"?anchor.value:"";
        if(!value.days.length)throw Error("Select weekdays.");
        if(value.from&&value.until&&value.until<value.from)throw Error("Check first and last dates.");
        if(repeat.value==="alternate"&&!value.anchor)throw Error("Choose a date in an active week.");
      }
      if(!list.hidden && (!value.blocks.length || value.blocks.some(b=>!W.validBlock(b))))
        throw Error("Check both times and the next-day setting.");
      return value;
    }
    const row={box,choice,target,desc,read,raw};
    rows.push(row);
    button(box,"Split into another entry",()=>{
      let start;
      try {
        start=read(window.BTHWork);
        if(shifts.length>1){
          const moved=shifts.pop();moved.row.remove();
          start.blocks=[start.blocks.at(-1)];
        }
      }catch {start=raw;}
      const duplicate=add({...start,place:raw.place,excerpt:raw.excerpt,issues:["Edit the new entry and check both parts."]});
      update();focus(duplicate);
    },"ghost split-note");
    button(box,"Remove entry",()=>{
      rows.splice(rows.indexOf(row),1);box.remove();
      group.hidden=!group.querySelector(".note-item");manual.focus();update();
    });
    return choice;
  }
  src.items.forEach(add);
  const manual=button(host,"Enter a missing commitment",()=>{
    const choice=add({place:"Manual",kind:"other",issues:["Enter the missing details."]});
    update();focus(choice);
  });
  return rows;
}

// Apply patterns before exceptions, regardless of sentence order. Reported
// dates already in the ledger override a new pattern for the same job.
export function mergeNotes(W,draft,rows,ui,first,end) {
  let problem="",count=0;
  const pending=[];
  for(const row of rows) {
    row.target.parentNode.hidden=true;
    if(row.confirm)row.confirm.parentNode.hidden=true;
    row.box.classList.toggle("excluded",row.choice.value==="exclude");
    if(row.choice.value==="exclude"){row.desc.textContent="Excluded";continue;}
    try {
      const value=row.read(W);
      pending.push({row,value});
      if(!row.choice.value)problem="Verify each uncertain entry or choose Exclude.";
    } catch(e) {
      row.desc.textContent=e.message;
      problem="Complete the missing details or exclude the entry.";
    }
  }
  pending.sort((a,b)=>Number(!!a.value.dates)-Number(!!b.value.dates));
  for(const {row,value:p} of pending) {
    const {key,id,kind,label,dates,mode,blocks}=p;
    const matches=draft.next.filter(r=>r.kind===kind);
    const sig=signature(p);
    const dup=matches.find(r=>r.noteKeys?.some(k=>k===sig||k===key) || p.days && r.days && signature(r)===sig);
    count++;
    if(dup) {
      draft.duplicates++;row.desc.textContent="Already reviewed · keeping "+dup.label+" and its corrections.";continue;
    }
    let job;
    const candidates=matches.filter(r=>dates||!r.days?.length);
    const related=dates && !mode && kind==="work" && candidates.some(r=>dates.some(d=>W.actual(r,d).length));
    if(related || (dates && mode) || (!dates && kind==="work" && candidates.length)) {
      const target=row.target;
      target.parentNode.hidden=false;
      const opts=[["","Choose a schedule"],...candidates.map(r=>[r.id,r.label])];
      if(!mode||mode==="add")opts.push(["new","New, separate schedule"]);
      if(target.dataset.options!==JSON.stringify(opts)){
        const current=target.value;
        target.replaceChildren(...opts.map(([v,t])=>new Option(t,v)));
        target.dataset.options=JSON.stringify(opts);
        target.value=current && opts.some(([v])=>v===current)?current:
          mode && candidates.length===1?candidates[0].id:mode==="add"&&!candidates.length?"new":"";
      }
      if(!target.value) {
        problem=row.desc.textContent="Select the related schedule or change how these dates apply.";
        continue;
      }
      job=candidates.find(r=>r.id===target.value);
      if(related&&job) {
        problem=row.desc.textContent="Choose Add hours or Replace all hours for this job, or select a separate schedule.";
        continue;
      }
    }
    if(!job) {
      job={id,kind,label,dated:{},changes:{}};
      draft.next.push(job);
    }
    let affected;
    if(dates) {
      if(job.id!==id) {
        const touched=dates.filter(d=>job.changes[d] || job.dated?.[d]);
        if(touched.length) {
          const check=JSON.stringify([job.id,sig,touched]);
          if(row.confirm?.dataset.forChange!==check){
            row.confirm?.parentNode.remove();
            row.confirm=ui.field(row.box,"I checked the existing hours on "+touched.join(", ")+" and want this change.","checkbox",false,"accept-note-change");
            row.confirm.dataset.forChange=check;
          }
          row.confirm.parentNode.hidden=false;
          if(!row.confirm.checked){problem=row.desc.textContent="Check the existing dated hours before changing them.";continue;}
        }
        job.changes=W.correct(job,dates,mode,blocks).changes;
      } else job.dated=Object.fromEntries(dates.map(d=>[d,blocks]));
      affected=dates;
      row.desc.textContent=job.label+" · "+(mode||"Specific dates")+" · "+(blocks.map(ui.times).join(", ")||"Day off");
    } else {
      Object.assign(job,{days:p.days,blocks,from:p.from,until:p.until,anchor:p.anchor});
      affected=W.range(first,end).filter(d=>W.regular(job,d).length);
      row.desc.textContent=ui.summary(job)+(!p.from&&!p.until?" · All report months":"")+
        (job.coverage?.length?" · Existing dated shifts and corrections take priority.":"");
    }
    job.noteKeys=[...new Set([...(job.noteKeys||[]),key,sig].filter(Boolean))];
    row.desc.textContent+=" · "+(affected.join(", ")||"No occurrences in this period");
  }
  return {problem,count};
}
