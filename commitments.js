/* Session-only commitment editor and dated preview. All imported strings are text. */
window.BTHCommitments=function(refresh,config) {
  "use strict";
  const W=window.BTHWork,S=window.BTHSchedule,$=id=>document.getElementById(id);
  const editor=$("workEditor"),details=$("dayDetails"),calendar=$("calendar");
  const days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const short=d=>W.local(d).toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
  const pretty=d=>short(d)+", "+d.slice(0,4);
  const time=n=>S.formatTime(n)+"m";
  const times=b=>time(b.startMin)+"–"+time(b.endMin)+(b.endMin>=1440?" next day":"");
  const hrs=n=>S.formatTotal(n)+" h";
  const clock=n=>n==null?"":[Math.floor(n/60)%24,n%60].map(x=>String(x).padStart(2,"0")).join(":");
  const span=r=>r.from===r.until?r.from:r.from+" – "+r.until;
  let rules=[],prior,selected,last,cfg,serial=0,opener;
  const newId=()=>"job"+(++serial);
  function el(parent,tag,text="",cls="") {
    const node=document.createElement(tag);
    node.className=cls;node.textContent=text;parent.append(node);
    return node;
  }
  const note=(host,text)=>el(host,"p",text,"hint");
  function button(host,text,click,cls="ghost") {
    const b=el(host,"button",text,cls);b.type="button";b.onclick=click;return b;
  }
  function field(host,label,type,value="",cls="") {
    const wrap=el(host,"label",label,type==="checkbox"?"check":"");
    const n=el(wrap,type==="select"?"select":"input","",cls);
    if(type!=="select")n.type=type;
    if(type==="checkbox"){n.checked=!!value;wrap.prepend(n);}
    else n.value=value;
    n.autocomplete="off";
    return n;
  }
  function select(host,label,options,value,cls) {
    const node=field(host,label,"select","",cls);
    for(const [key,text] of options) node.add(new Option(text,key));
    node.value=value;
    return node;
  }
  function focus(node) {
    node.focus({preventScroll:true});
    node.scrollIntoView({block:node.offsetHeight>innerHeight*.65?"start":"center",behavior:"instant"});
  }
  function save(next,message,date) {
    prior=rules;rules=next;$("undoWork").hidden=false;
    $("workStatus").textContent=message;
    selected=date||selected;
    $("actualDates").open=true;
    refresh();
    focus(selected&&last?.calendar[selected]?details:$("undoWork"));
  }
  $("undoWork").onclick=()=>{
    if(!editor.hidden){focus(editor.querySelector("input,button"));return;}
    rules=prior;prior=null;$("undoWork").hidden=true;
    $("workStatus").textContent="Change undone.";refresh();
    focus(selected&&last?.calendar[selected]?details:$("addUnavailable"));
  };

  function clocks(host,b={}) {
    const row=el(host,"div","","time-options shift");
    const start=field(row,"Starts","time",clock(b.startMin),"u-start");
    const end=field(row,"Ends","time",clock(b.endMin),"u-end");
    const next=field(row,"Ends next day","checkbox",b.endMin>=1440,"next-day");
    function read() {
      const startMin=S.parseTime(start.value),finish=S.parseTime(end.value);
      const endMin=finish===null?null:finish+(next.checked?1440:0);
      return {startMin,endMin};
    }
    return {row,start,end,next,read};
  }
  function datesPicker(host,initial) {
    const list=el(host,"div");
    function add(date) {
      const line=el(list,"div","","time-options");
      const from=field(line,"Date","date",date,"date-from");
      const until=field(line,"Through (optional)","date","","date-until");
      const desc=note(line,"");
      function update() {
        desc.textContent=from.value?short(from.value)+(until.value?" – "+short(until.value):""):"";
      }
      from.oninput=until.oninput=update;update();
      button(line,"Remove date",()=>{line.remove();plus.focus();});
      return from;
    }
    const plus=button(host,"Add another date or range",()=>add("").focus());
    if(Array.isArray(initial)&&initial.length)initial.forEach(add);
    else add(initial||"");
    return ()=>{
      const dates=new Set();
      for(const line of list.children) {
        const [from,end]=Array.from(line.querySelectorAll("input"),i=>i.value);
        if(!from||end&&end<from)throw Error("Enter each date and check the order of your range.");
        if(end&&Date.parse(end)-Date.parse(from)>3660*86400000)throw Error("Use a range of ten years or less.");
        for(const d of W.range(from,end||from))dates.add(d);
      }
      if(!dates.size)throw Error("Select at least one date.");
      return [...dates].sort();
    };
  }
  function summary(r) {
    if(!r.days?.length) {
      const dates=Object.keys(r.dated||{}).sort();
      return dates.length+" specific dates · "+dates[0]+(dates.length>1?" through "+dates.at(-1):"");
    }
    return (r.anchor?"Alternate weeks from the week of "+r.anchor:"Every week")+" · "+r.days.map(d=>days[d]).join(", ")+
      (r.from?" from "+r.from:"")+(r.until?" through "+r.until:"")+" · "+r.blocks.map(times).join(", ");
  }
  function openEditor(mode,r,date) {
    if(!editor.hidden){focus(editor.querySelector("input,button"));return;}
    opener=document.activeElement;
    editor.hidden=false;editor.replaceChildren();
    const series=mode==="series",fresh=!r;
    const title={series:r?"Edit recurring schedule":"Add recurring schedule",specific:"Add specific dates",
      replace:"Replace hours for this date",add:"Add another shift",off:"Mark day off",restore:"Restore regular hours"}[mode];
    el(editor,"h3",title+(r?" · "+r.label:""));
    let label,kind,weekday,from,until,repeat,anchor,getDates;
    if(series||fresh) {
      const fields=el(editor,"div","","grid2");
      label=field(fields,"Short label","text",r?.label||"","job-label");label.maxLength=48;label.placeholder="Work, childcare, clinic…";
      kind=select(fields,"Type",[["work","Work"],["other","Other commitment"]],r?.kind||"work","job-kind");
    }
    if(series) {
      if(r) note(editor,"This changes every regular occurrence across report months. Dated changes stay in place. Current schedule · "+summary(r));
      const group=el(editor,"fieldset");
      el(group,"legend","Repeat on");
      weekday=days.map((day,i)=>field(group,day,"checkbox",r?.days.includes(i),"work-day"));
      const options=el(editor,"div","","grid2");
      from=field(options,"First date (optional)","date",r?.from,"series-from");
      until=field(options,"Last date (optional)","date",r?.until,"series-until");
      repeat=select(options,"Repeat",[["weekly","Every week"],["alternate","Every other week"]],r?.anchor?"alternate":"weekly");
      anchor=field(options,"Date in an active week (Sun–Sat)","date",r?.anchor,"anchor");
      repeat.onchange=()=>anchor.parentNode.hidden=repeat.value!=="alternate";
      repeat.onchange();
    } else {
      if(r&&date) note(editor,"Current hours on "+pretty(date)+" · "+(W.actual(r,date).map(times).join(", ")||"None"));
      if(r) note(editor,({replace:"Replaces all shifts for this schedule on the selected dates only.",
        add:"Keeps all existing hours.",off:"Removes all shifts starting on the selected dates for this schedule only.",
        restore:"Clears date corrections and brings back the original hours."})[mode]);
      getDates=datesPicker(editor,date);
    }
    const shifts=[];
    if(!["off","restore"].includes(mode)) {
      note(editor,"Enter each shift separately. For midnight at the end of a day or a later overnight end, select Ends next day.");
      const list=el(editor,"div");
      const empty=note(editor,"No time blocks. Add a time block to save or cancel to keep your previous schedule.");
      function add(b) {
        const shift=clocks(list,b);shifts.push(shift);empty.hidden=true;
        button(shift.row,"Delete time block",()=>{
          shifts.splice(shifts.indexOf(shift),1);shift.row.remove();empty.hidden=!!shifts.length;plus.focus();
        },"ghost remove-time");
        return shift;
      }
      const plus=button(editor,"Add time block",()=>add().start.focus(),"ghost add-unavailable-time");
      const initial=series?r?.blocks:mode==="replace"&&!r.days?.length?W.actual(r,date):[];
      if(initial?.length)initial.forEach(add);else add();
    }
    const error=el(editor,"p","","class-error");error.hidden=true;error.setAttribute("role","alert");
    const actions=el(editor,"div","","work-actions");
    const close=()=>{editor.replaceChildren();editor.hidden=true;};
    button(actions,series?"Save recurring schedule":"Apply to selected dates",()=>{
      try {
        const blocks=shifts.map(s=>s.read());
        if(!blocks.length&&!["off","restore"].includes(mode))throw Error("Add a time block or cancel.");
        if(blocks.some(b=>!W.validBlock(b)))throw Error("Check start and end times. Select Ends next day for an overnight shift of up to 24 hours.");
        let item=r||{id:newId(),changes:{},dated:{}};
        if(label)item={...item,kind:kind.value,label:label.value.trim()||(kind.value==="work"?"Work":"Other")};
        let dates=[];
        if(series) {
          const active=weekday.flatMap((n,i)=>n.checked?[i]:[]);
          if(!active.length)throw Error("Select one or more weekdays.");
          if(from.value&&until.value&&until.value<from.value)throw Error("Last date must follow the first date.");
          if(repeat.value==="alternate"&&!anchor.value)throw Error("Choose a date in an active week.");
          item={...item,blocks,from:from.value,until:until.value,days:active,anchor:repeat.value==="alternate"?anchor.value:""};
          if(r&&!confirm("Apply to all regular dates? "+summary(item)+". Dated changes will be kept."))return;
        } else {
          dates=getDates();
          if(fresh) item.dated=Object.fromEntries(dates.map(d=>[d,blocks]));
          else item=W.correct(item,dates,mode,blocks);
        }
        close();
        save(fresh?[...rules,item]:rules.map(rule=>rule===r?item:rule),item.label+" updated. "+(dates.length?dates.length+" date(s).":summary(item)),dates.includes(date)?date:dates[0]);
      } catch(e){error.textContent=e.message;error.hidden=false;}
    },"primary save-work");
    button(actions,"Cancel",()=>{close();focus(opener?.isConnected?opener:$("addUnavailable"));},"ghost remove-unavailable-group");
    focus(editor.querySelector("input,button"));
  }
  $("addUnavailable").onclick=()=>openEditor("series");
  $("addDates").onclick=()=>openEditor("specific");
  document.addEventListener("click",event=>{
    if(!event.target.closest('a[href="#actualDates"]'))return;
    event.preventDefault();
    $("actualDates").open=true;
    focus($("actualDates").querySelector("summary"));
  });

  function schedules(period) {
    const host=$("schedules");host.replaceChildren();
    rules.forEach(r=>{
      const box=el(host,"div","","job-summary");
      el(box,"strong",r.label+" · "+(r.kind==="work"?"Work":"Other"));
      note(box,summary(r));
      if(r.coverage?.length&&period) {
        const missing=W.gaps(r.coverage,period.startISO,period.endISO);
        note(box,"Source dates · "+r.coverage.map(span).join(", ")+(missing.length?
          ". No source for "+missing.map(span).join(", ")+". Check for another pay period. Gaps do not mean days off.":"."));
      }
      const dates=[...new Set([...Object.keys(r.dated||{}),...Object.keys(r.changes||{})])].sort();
      if(dates.length) {
        const list=el(box,"details");el(list,"summary","Dated hours & changes ("+dates.length+")");
        for(const d of dates) {
          const line=el(list,"div","","work-actions");
          const blocks=W.actual(r,d);
          el(line,"span",pretty(d)+" · "+(blocks.map(times).join(", ")||"Day off"));
          button(line,"Edit "+d,()=>openEditor("replace",r,d));
          if(r.changes[d])button(line,"Restore regular hours",()=>openEditor("restore",r,d));
        }
      }
      const actions=el(box,"div","","work-actions");
      if(r.days?.length)button(actions,"Edit recurring schedule",()=>openEditor("series",r));
      button(actions,"Delete schedule",()=>{
        if(!editor.hidden){focus(editor.querySelector("input,button"));return;}
        if(confirm("Delete "+r.label+" including every date and correction? "+summary(r)))save(rules.filter(x=>x!==r),"Schedule deleted.");
      });
    });
  }
  function editClass(row,date) {
    selected=date;showDay();
    const items=[...document.querySelectorAll("#classList .class-item")].filter(i=>i.querySelector(".c-code").value.trim());
    const item=items[row.classIndex];
    const back=$("returnDate");back.hidden=false;item.before(back);
    back.onclick=()=>{back.hidden=true;$("classList").before(back);$("actualDates").open=true;focus(details);};
    const meeting=[...item.querySelectorAll(".meeting-row")].find(m=>Number(m.querySelector(".m-day").value)===W.local(date).getDay()&&
      S.parseTime(m.querySelector(".m-start").value)===row.startMin);
    focus(meeting&&row.fixed?meeting.querySelector(".m-start"):item.querySelector(".c-code"));
  }
  function dayActions(host,r,date) {
    const actions=el(host,"div","","work-actions");
    const options={replace:"Replace hours for this date",add:"Add another shift",off:"Mark day off"};
    if(r.changes?.[date])options.restore="Restore regular hours";
    if(r.days?.length)options.series="Edit recurring schedule";
    for(const [mode,label] of Object.entries(options))button(actions,label,()=>openEditor(mode,r,date));
  }
  function showDay() {
    details.replaceChildren();
    const d=last?.calendar[selected];if(!d)return;
    el(details,"h3",pretty(selected));
    if(!d.inRange)note(details,"Outside your partial report. Only commitments are shown.");
    const gaps=[];
    let cursor=0;
    for(const block of [...d.blocked,{startMin:1440,endMin:1440}]) {
      if(cursor<block.startMin)gaps.push(time(cursor)+"–"+time(block.startMin));
      cursor=block.endMin;
    }
    note(details,"Free of work and other commitments · "+(gaps.join(", ")||"No openings")+". Check class and study times below.");
    button(details,"Back to calendar",()=>focus(calendar.querySelector('[aria-pressed="true"]')));
    for(const r of rules) {
      const entries=d.entries.filter(e=>e.id===r.id);
      if(!entries.length&&!r.changes[selected]&&!r.days?.length)continue;
      const box=el(details,"div","","job-summary");
      el(box,"strong",(r.kind==="work"?"Work":"Other")+" · "+r.label);
      if(!entries.length)note(box,r.changes[selected]?.mode==="off"?"Day off":"No shift");
      for(const e of entries) {
        note(box,times(e.shift)+(e.origin!==selected?" · starts "+e.origin:e.shift.endMin>=1440?" · ends "+W.offset(selected,1):"")+
          (e.source?" · "+e.source.type+" · "+e.source.file+" · "+e.source.place:""));
        if(e.origin!==selected)button(box,"Edit shift starting "+e.origin,()=>openEditor("replace",r,e.origin));
      }
      dayActions(box,r,selected);
    }
    button(details,"Add specific commitment",()=>openEditor("specific",null,selected));
    for(const row of d.education) {
      const line=el(details,"div","","work-actions");
      el(line,"span",row.activity+" · "+row.code+" · "+times(row));
      button(line,"Edit "+row.code,()=>editClass(row,selected));
    }
    for(const b of calendar.querySelectorAll("[data-date]"))b.setAttribute("aria-pressed",String(b.dataset.date===selected));
  }

  function render(result,settings) {
    cfg=settings;last=result;
    schedules(result?.period);calendar.replaceChildren();details.replaceChildren();$("overlaps").replaceChildren();
    if(!result)return;
    const dates=Object.values(result.calendar);
    for(const d of dates) {
      d.education=[];
      d.inRange=(!cfg.startDate||d.date>=cfg.startDate)&&(!cfg.endDate||d.date<=cfg.endDate);
    }
    for(const row of [...result.attendanceRows,...result.studyRows]) {
      result.calendar[W.iso(row.dateObj)].education.push({...row,activity:row.fixed?"Fixed class":result.studyRows.includes(row)?"Study":"Flexible class"});
    }
    note(calendar,"FTW · "+result.period.startISO+" – "+result.period.endISO+" · All classes and study, regardless of form selection.");
    for(let i=0;i<dates.length;i+=7) {
      const week=dates.slice(i,i+7);
      let work=0,edu=0;
      const grid=el(calendar,"div","","week-grid");
      for(const d of week) {
        d.education.sort((a,b)=>a.startMin-b.startMin);
        const b=button(grid,short(d.date),()=>{selected=d.date;showDay();focus(details);},"date-cell");
        b.dataset.date=d.date;
        const mins=W.minutes(d.education);
        if(d.inRange){work+=d.workMin;edu+=mins;}
        else {b.classList.add("outside");el(b,"small","Outside");}
        if(d.workMin)el(b,"small","Work "+hrs(d.workMin),"work-tag");
        if(d.entries.some(e=>e.kind==="other"))el(b,"small","Other","other-tag");
        for(const type of ["Fixed class","Flexible class","Study"]) {
          const total=W.minutes(d.education.filter(e=>e.activity===type));
          if(total)el(b,"small",type+" "+hrs(total),"edu-tag");
        }
        if(mins)el(b,"small","Edu "+hrs(mins));
        if(d.inRange&&!d.entries.length&&!mins)el(b,"small","Open");
        if(result.conflicts.some(c=>c.date===d.date))el(b,"small","Overlap","other-tag");
      }
      el(calendar,"p","Week of "+short(week[0].date)+" · Work "+hrs(work)+" · Education "+hrs(edu),"week-totals");
    }
    for(const {date,entry,meeting,minutes} of result.conflicts) {
      const box=el($("overlaps"),"div","","class-error");
      el(box,"strong",pretty(date)+" · "+minutes+" min overlap");
      el(box,"div",meeting.code+" "+times(meeting)+" and "+entry.label+" "+times(entry)+". Fixed hours stay as entered.");
      const actions=el(box,"div","","work-actions");
      button(actions,"Edit "+meeting.code,()=>editClass(meeting,date));
      button(actions,"Edit "+entry.label,()=>openEditor("replace",rules.find(r=>r.id===entry.id),entry.origin));
    }
    showDay();
  }
  function mismatch(name) {
    const key=W.identity(name);
    return !!key && [W.identity($("name").value),...rules.map(r=>r.owner)].some(n=>n&&n!==key);
  }
  const submit=window.BTHUpload($("workFiles"),$("importWork"),$("workStatus"),async (files,finish)=>{
    try {
      const {review}=await import("./work-review.mjs?v=8.1.0");
      await review(files,rules,config(),{el,button,note,field,clocks,select,span,times,hrs,newId,save,focus,finish,datesPicker,summary});
    } catch {
      if($("workReview").open)$("cancelWork").click();
      finish();
      $("workStatus").textContent="Could not load this review. Retry with fewer files or enter the hours manually.";
    }
  },()=>{
    if(!editor.hidden){focus(editor.querySelector("input,button"));return false;}
    return true;
  });
  $("reviewNote").onclick=()=>{
    const box=$("noteText");
    if(!box.value.trim()){box.focus();return;}
    if(!editor.hidden||$("importWork").disabled)return submit([]);
    submit([new File([box.value],"Pasted note.txt",{type:"text/plain"})]);
    box.value="";
  };
  return {rules:()=>rules,render,mismatch};
};
