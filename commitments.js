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
  const longDays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const lengthText=n=>n%60===0?n/60+(n===60?" hour":" hours"):n+" minutes";
  function explain(rule) {
    const r=rule.relative;
    const when=String(rule.days)==="1,2,3,4,5"?"Monday through Friday":rule.days.map(d=>longDays[d]).join(", ");
    const name=rule.kind==="work"?"You work":rule.label;
    const subject=rule.kind==="work"?"Your shift":"This commitment";
    return name+" "+when+". "+subject+(r.before?" ends ":" starts ")+(r.delay?lengthText(r.delay):"right")+
      (r.before?" before ":" after ")+"your "+(r.which?r.which+" ":"")+"scheduled class"+
      (r.duration?" and lasts "+lengthText(r.duration):r.before?" and starts at "+time(r.endpoint):" and ends at "+time(r.endpoint))+".";
  }
  function describe(b,date) {
    const start=b.delta?W.offset(date,b.delta):date;
    return (start===date?"":start+" · ")+times(b)+(b.endMin>=1440?" · ends "+W.offset(start,1):"")+
      (b.trigger?" · "+b.trigger.code+" on "+date+" "+times(b.trigger):"");
  }
  // Both the manual editor and the import dialog use this same draft.
  // Date controls stay mounted while typing so keyboard focus is preserved.
  function timing(host,initial={}) {
    const r=initial.relative;
    const method=select(host,"Set times by",[["fixed","Clock times"],["after","Start after a class"],["before","Finish before a class"]],
      !r?"fixed":r.before?"before":"after","time-method");
    const body=el(host,"div","","class-timing");
    const options=el(body,"div","","grid2");
    const which=select(options,"Which scheduled class?",[["","Choose a class"],["first","First of the day"],["last","Last of the day"]],r?.which??"last","which-class");
    const delay=field(options,"Gap in minutes (0 for no gap)","number",r?r.delay??"":0,"class-delay");
    const basis=select(options,"Set the other time by",[["duration","Duration"],["clock","Same-day clock time"]],r?.endpoint!=null?"clock":"duration","time-basis");
    const duration=field(options,"Length in minutes","number",r?.duration??"","class-duration");
    const endpoint=field(options,"End time","time",clock(r?.endpoint),"class-endpoint");
    for(const input of [delay,duration]){input.min=input===delay?0:1;input.max=1440;}
    const travel=select(body,"Keep the gap free of study and flexible attendance?",[["","Choose how to use the gap"],["yes","Yes, reserve it as Other (travel)"],["no","No, allow flexible hours here"]],
      !r?.delay||r?.reserve==null?"":r.reserve?"yes":"no","reserve-gap");
    const description=el(body,"p","","rule-description");
    const status=note(body,"");
    status.setAttribute("role","status");
    function decision(parent,label,answer,common=false){
      const wrap=el(parent,"div","","grid2");
      const choices=common?[["later","Review later"],["skip","No shift"],["hours","Specific hours"]]:
        [["","Use the rule"],["later","Review later"],["skip","No shift"],["hours","Specific hours"]];
      const choice=select(wrap,label,choices,typeof answer==="object"?"hours":answer||(common?"later":""),common?"no-class":"date-answer");
      const fields=el(wrap,"div","","grid2");
      const start=field(fields,"Start","time",clock(answer?.startMin),"answer-start");
      const end=field(fields,"End","time",clock(answer?.endMin),"answer-end");
      const overnight=field(fields,"Ends next day","checkbox",answer?.endMin>=1440);
      function read(){
        fields.hidden=choice.value!=="hours";
        if(fields.hidden)return choice.value;
        const block={startMin:S.parseTime(start.value),endMin:S.parseTime(end.value)};
        if(overnight.checked&&block.endMin!=null)block.endMin+=1440;
        return W.validBlock(block)?block:null;
      }
      read();
      return {wrap,read,choice};
    }
    const common=decision(body,r?.fallbackDays?.length?"Without class on "+r.fallbackDays.map(d=>days[d]).join(", "):"On all matching days without a scheduled class",r?.fallback,true);
    const list=el(body,"div","","calculated-dates"),rows=new Map();
    const active=()=>method.value!=="fixed";
    function display(){
      body.hidden=!active();
      duration.parentNode.hidden=basis.value!=="duration";
      endpoint.parentNode.hidden=!duration.parentNode.hidden;
      endpoint.parentNode.firstChild.textContent=method.value==="after"?"End time":"Start time";
      travel.parentNode.hidden=!(delay.valueAsNumber>0);
    }
    display();
    method.onchange=()=>{
      if(!r)which.value=method.value==="before"?"first":"last";
      method.dispatchEvent(new Event("input",{bubbles:true}));
    };
    function read(rule){
      display();
      if(!active())return rule;
      list.hidden=true;description.textContent="";status.textContent="";
      const before=method.value==="before";
      const rel={before,which:which.value,delay:delay.valueAsNumber,
        duration:duration.parentNode.hidden?null:duration.valueAsNumber,
        endpoint:endpoint.parentNode.hidden?null:S.parseTime(endpoint.value),
        reserve:!!delay.valueAsNumber&&travel.value==="yes",fallback:common.read(),fallbackDays:r?.fallbackDays,answers:{...r?.answers}};
      const problems=[];
      const check=(ok,message)=>{if(!ok)problems.push(message);};
      check(!!rel.which,"Choose your first or last class.");
      check(delay.value!==""&&delay.validity.valid,"Enter a gap of 0 to 1,440 minutes.");
      check(basis.value==="clock"?rel.endpoint!=null:duration.value!==""&&duration.validity.valid,
        basis.value==="clock"?"Enter the other clock time.":"Enter a length of 1 to 1,440 minutes.");
      if(problems.length){status.textContent=problems.join(" ");throw Error(status.textContent);}
      check(!rel.delay||travel.value,"Choose whether to reserve the gap.");
      check(rel.fallback,"Check both times for days without class.");
      const next={...rule,relative:rel,blocks:[],changes:{...rule.changes},source:rule.source||{type:"Manual"}};
      const settings=config(),fixed=S.fixedAt(settings);
      if(!Number.isInteger(settings.year))throw Error("Check your report year.");
      const period=S.reportPeriod(settings.year,settings.month);
      const dates=W.range(period.startISO,period.endISO).filter(d=>W.applies(next,d)&&
        (!settings.startDate||d>=settings.startDate)&&(!settings.endDate||d<=settings.endDate));
      description.textContent=explain(next);
      let missing=0,free=0;
      for(const row of rows.values())row.box.hidden=true;
      for(const date of dates){
        if(!rows.has(date)){
          const box=el(list,"div","","calculated-day");
          box.dataset.trigger=date;
          const line=el(box,"p");
          const answer=decision(box,"Change only "+pretty(date),rel.answers[date]);
          rows.set(date,{box,line,answer});
        }
        const {box,line,answer}=rows.get(date);
        box.hidden=false;
        const day=fixed(date),noClass=!day.missing&&!day.meetings.length;
        const override=next.changes[date]&&next.changes[date].mode!=="add"||next.dated?.[date];
        answer.choice.querySelector('[value="later"]').hidden=!noClass;
        answer.wrap.hidden=!!override;
        if(!override){
          const value=answer.read();
          check(value!==null,"Check both times on "+date+".");
          if(noClass){
            if(value)rel.answers[date]=value;else delete rel.answers[date];
            free++;
          } else if(value&&value!=="later"&&answer.choice.dataset.edited){
            next.changes=W.correct(next,[date],value==="skip"?"off":"replace",value==="skip"?[]:[value]).changes;
          }
          answer.choice.oninput=()=>answer.choice.dataset.edited="yes";
        }
        const plan=W.plan(next,date,day);
        if(plan.pending)missing++;
        const hours=plan.blocks.map(b=>describe(b,date)).join(", ");
        line.textContent=pretty(date)+" · "+(plan.override?"Dated change · ":"")+
          (plan.pending?(noClass?"You have no scheduled class on "+longDays[W.local(date).getDay()]+". "+(rule.kind==="work"?"When do you work that day?":"When are you busy that day?")+" Pending.":plan.pending):
          plan.skipped||!hours?"No shift":plan.fallback?"No class · ":"")+
          (hours?(plan.pending?" · ":"")+hours:"")+(plan.gap?" · Other (travel) "+describe({...plan.gap,trigger:null},date):"");
      }
      list.hidden=false;
      common.wrap.hidden=!free&&!r?.fallback;
      status.textContent=(dates.length?missing?missing+(missing===1?" date":" dates")+" pending. Unresolved hours stay open. After adding classes, choose Edit recurring schedule to check the dates.":"Check each calculated time. These are estimates.":"No matching dates in this report.")+" "+problems.join(" ");
      if(problems.length)throw Error(problems.join(" "));
      return next;
    }
    return {read,active,display,method,body};
  }
  function summary(r) {
    if(!r.days?.length) {
      const dates=Object.keys(r.dated||{}).sort();
      return dates.length+" specific dates · "+dates[0]+(dates.length>1?" through "+dates.at(-1):"");
    }
    return (r.anchor?"Alternate weeks from the week of "+r.anchor:"Every week")+" · "+r.days.map(d=>days[d]).join(", ")+
      (r.from?" from "+r.from:"")+(r.until?" through "+r.until:"")+" · "+(r.relative?explain(r):r.blocks.map(times).join(", "));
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
      if(r&&date) note(editor,"Current hours on "+pretty(date)+" · "+(W.plan(r,date,S.fixedAt(config())(date)).blocks.map(b=>describe(b,date)).join(", ")||"None"));
      if(r) note(editor,({replace:"Replaces all shifts for this schedule on the selected dates only.",
        add:"Keeps all existing hours.",off:"Removes this schedule’s shifts and linked travel for the selected dates only.",
        restore:"Clears date corrections and brings back the original hours."})[mode]);
      getDates=datesPicker(editor,date);
    }
    const shifts=[];
    const timer=series?timing(editor,r):null;
    const fixedBox=el(editor,"div");
    if(!["off","restore"].includes(mode)) {
      note(fixedBox,"Enter each shift separately. For midnight at the end of a day or a later overnight end, select Ends next day.");
      const list=el(fixedBox,"div");
      const empty=note(fixedBox,"No time blocks. Add a time block to save or cancel to keep your previous schedule.");
      function add(b) {
        const shift=clocks(list,b);shifts.push(shift);empty.hidden=true;
        button(shift.row,"Delete time block",()=>{
          shifts.splice(shifts.indexOf(shift),1);shift.row.remove();empty.hidden=!!shifts.length;plus.focus();
        },"ghost remove-time");
        return shift;
      }
      const plus=button(fixedBox,"Add time block",()=>add().start.focus(),"ghost add-unavailable-time");
      const initial=series?r?.blocks:mode==="replace"&&!r.days?.length?W.actual(r,date):[];
      if(initial?.length)initial.forEach(add);else add();
    }
    const error=el(editor,"p","","class-error");error.hidden=true;error.setAttribute("role","alert");
    const actions=el(editor,"div","","work-actions");
    const close=()=>{editor.oninput=null;editor.replaceChildren();editor.hidden=true;};
    if(timer){
      editor.oninput=()=>{
        timer.display();
        fixedBox.hidden=timer.active();
        error.hidden=true;
        if(!timer.active())return;
        try{
          timer.read({...r,kind:kind.value,label:label.value||"Other",from:from.value,until:until.value,
            anchor:repeat.value==="alternate"?anchor.value:"",days:weekday.flatMap((n,i)=>n.checked?[i]:[])});
        }catch(e){error.textContent=e.message;error.hidden=false;}
      };
      editor.oninput();
    }
    button(actions,series?"Save recurring schedule":"Apply to selected dates",()=>{
      try {
        const blocks=timer?.active()?[]:shifts.map(s=>s.read());
        if(!timer?.active()&&!blocks.length&&!["off","restore"].includes(mode))throw Error("Add a time block or cancel.");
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
          if(timer.active())item=timer.read(item);
          else delete item.relative;
          if(r&&!confirm("Apply to all regular dates? "+summary(item)+". Dated changes will be kept."))return;
        } else {
          dates=getDates();
          if(fresh) item.dated=Object.fromEntries(dates.map(d=>[d,blocks]));
          else item=W.correct(item,dates,mode,blocks);
        }
        close();
        save(fresh?[...rules,item]:rules.map(rule=>rule===r?item:rule),item.label+" updated. "+(dates.length?dates.length+(dates.length===1?" date.":" dates."):summary(item)),dates.includes(date)?date:dates[0]);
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
    const fixed=S.fixedAt(cfg);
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
          const plan=W.plan(r,d,r.relative&&fixed(d));
          el(line,"span",pretty(d)+" · "+(plan.blocks.map(b=>describe(b,d)).join(", ")||plan.pending||"Day off"));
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
      const issue=d.issues.find(i=>i.id===r.id);
      if(issue)el(box,"p","Pending · "+issue.reason,"class-error");
      if(!entries.length&&!issue)note(box,r.changes[selected]?.mode==="off"?"Day off":d.skipped.includes(r.id)?"No shift on this class-free day.":"No shift");
      for(const e of entries) {
        note(box,(e.gap?"Other · Travel · ":e.trigger?"Calculated · ":e.fallback?"Class-free hours · ":"")+describe(e.shift,e.origin)+(e.startDate!==selected?" · starts "+e.startDate:"")+
          (e.source?" · "+e.source.type+" · "+e.source.file+" · "+e.source.place:""));
        if(e.origin!==selected){
          button(box,"Edit shift for "+e.origin,()=>openEditor("replace",r,e.origin));
          button(box,"Mark "+e.origin+" off",()=>openEditor("off",r,e.origin));
        }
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

  let previousDates="";
  function render(result,settings) {
    const snapshot=result=>Object.values(result?.calendar||{}).filter(d=>d.inRange).map(d=>[d.date,JSON.stringify([
      d.entries.filter(b=>b.trigger||b.fallback).map(b=>[b.id,b.startMin,b.endMin,b.trigger?.code,b.gap]),d.issues,d.skipped])]);
    cfg=settings;last=result;
    schedules(result?.period);calendar.replaceChildren();details.replaceChildren();$("overlaps").replaceChildren();
    if(!result)return;
    const dates=Object.values(result.calendar);
    for(const d of dates) {
      d.education=[];
      d.inRange=(!cfg.startDate||d.date>=cfg.startDate)&&(!cfg.endDate||d.date<=cfg.endDate);
    }
    const now=new Map(snapshot(result)),changed=[];
    if(previousDates&&rules.some(r=>r.relative)){
      for(const [date,value] of now)if(previousDates.get(date)!==value)changed.push(date);
    }
    if(changed.length)$("ruleChanges").textContent="Check updated dates · "+changed.join(", ");
    if(!rules.some(r=>r.relative))$("ruleChanges").textContent="";
    previousDates=now;
    if(editor.oninput)editor.oninput();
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
        if(d.issues.length)el(b,"small","Pending","other-tag");
        if(d.skipped.length)el(b,"small","No shift selected");
        if(d.inRange&&!d.entries.length&&!mins&&!d.issues.length&&!d.skipped.length)el(b,"small","Open");
        if(d.overlaps?.length||result.conflicts.some(c=>c.date===d.date))el(b,"small","Overlap","other-tag");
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
    const fromBox=files[0]===typed;
    try {
      const {review}=await import("./work-review.mjs?v=8.2.0");
      await review(files,rules,config(),{el,button,note,field,clocks,select,span,times,hrs,newId,save,focus,finish,datesPicker,summary,timing,describe,
        fixed:S.fixedAt(config()),clearDraft:()=>{if(fromBox)$("noteText").value="";}});
    } catch {
      if($("workReview").open)$("cancelWork").click();
      finish();
      $("workStatus").textContent="Could not load this review. Retry with fewer files or enter the hours manually.";
    } finally {typed=null;}
  },()=>{
    if(!editor.hidden){focus(editor.querySelector("input,button"));return false;}
    return true;
  });
  let typed;
  $("discardNote").onclick=()=>{$("noteText").value="";$("noteText").focus();};
  window.addEventListener("pagehide",()=>{$("noteText").value="";typed=null;if($("workReview").open)$("cancelWork").click();});
  $("reviewNote").onclick=()=>{
    const box=$("noteText");
    if(!box.value.trim()){box.focus();return;}
    if(!editor.hidden||$("importWork").disabled)return submit([]);
    typed=new File([box.value],"Schedule note.txt",{type:"text/plain"});
    submit([typed]);
  };
  return {rules:()=>rules,render,mismatch};
};
