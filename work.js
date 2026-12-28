/* Local date arithmetic and the commitment ledger. Fixed shifts use their
 * start date and class rules use their meeting date. Apply overrides before
 * splitting a shift at midnight. */
(function(root, factory) {
  if (typeof module === "object") module.exports = factory();
  else root.BTHWork = factory();
})(globalThis, function() {
  "use strict";
  const local = iso => new Date(iso+"T12:00:00");
  const iso = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  const validDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && iso(local(s))===s;
  function offset(s,n) {
    const d=local(s);
    d.setDate(d.getDate()+n);
    return iso(d);
  }
  function range(from,until) {
    const days=[];
    if (validDate(from)&&validDate(until))
      for(let s=from;s<=until;s=offset(s,1)) {
        days.push(s);
        if(s===until)break;
      }
    return days;
  }
  function validBlock({startMin:a,endMin:b}) {
    return Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<1440&&b>a&&b<=a+1440;
  }
  function applies(r,date) {
    const day=local(date).getDay();
    if (!r.days?.includes(day) || (r.from&&date<r.from) || (r.until&&date>r.until)) return false;
    if (r.anchor) {
      const sunday=s=>Date.parse(s)/86400000-local(s).getDay();
      if ((sunday(date)-sunday(r.anchor))%14) return false;
    }
    return true;
  }
  function regular(r,date) {
    return applies(r,date)?r.blocks:[];
  }
  function original(r,date) {
    return r.dated?.[date] ?? regular(r,date);
  }
  function actual(r,date) {
    const change=r.changes?.[date];
    if (!change) return original(r,date);
    if (change.mode==="off") return [];
    if (change.mode==="add") return original(r,date).concat(change.blocks);
    return change.blocks;
  }
  function correct(rule,dates,mode,blocks=[]) {
    const changes={...rule.changes};
    for(const date of dates) {
      if (mode==="restore") delete changes[date];
      else if (mode==="add" && changes[date]) {
        const old=changes[date];
        changes[date]={mode:old.mode==="add"?"add":"replace",blocks:old.blocks.concat(blocks)};
      } else changes[date]={mode,blocks:mode==="off"?[]:blocks};
    }
    return {...rule,changes};
  }
  function union(entries) {
    const out=[];
    for (const {startMin,endMin} of [...entries].sort((a,b)=>a.startMin-b.startMin)) {
      const last=out.at(-1);
      if (last&&last.endMin>=startMin) last.endMin=Math.max(last.endMin,endMin);
      else out.push({startMin,endMin});
    }
    return out;
  }
  const minutes=blocks=>blocks.reduce((n,b)=>n+b.endMin-b.startMin,0);
  // Date corrections belong to the triggering day, even when work starts
  // the evening before. Never detach the optional gap from its shift.
  function plan(r,date,fixed) {
    const rel=r.relative, change=r.changes?.[date];
    if(!rel || !applies(r,date) || r.dated?.[date] || change && change.mode!=="add")
      return {blocks:actual(r,date),override:!!(change||r.dated?.[date])};
    const extra=change?.blocks||[];
    const pending=reason=>({blocks:extra,pending:reason});
    if(!fixed || fixed.missing)return pending("Add or finish entering your scheduled classes, then review this date.");
    const {before,which,delay,duration,endpoint,reserve}=rel;
    if(!Number.isInteger(delay)||delay<0||delay>1440||
       (duration!=null?(!Number.isInteger(duration)||duration<1||duration>1440):
        (!Number.isInteger(endpoint)||endpoint<0||endpoint>=1440)))
      return pending("Check the gap and the length or clock time.");
    const meetings=fixed.meetings;
    if(!meetings.length) {
      const common=!rel.fallbackDays?.length||rel.fallbackDays.includes(local(date).getDay());
      const answer=rel.answers?.[date]||(common&&rel.fallback);
      if(answer==="skip")return {blocks:extra,skipped:true};
      if(validBlock(answer||{}))return {blocks:[answer,...extra],fallback:true};
      return pending(r.kind==="work"?"No scheduled class. When do you work that day?":"No scheduled class. Check when you are busy that day.");
    }
    if(!which && meetings.length>1)return pending("Choose the first or last scheduled class.");
    const trigger=meetings.reduce((a,b)=>which==="first" ? (a.startMin<=b.startMin?a:b) : (a.endMin>=b.endMin?a:b));
    const edge=before?trigger.startMin:trigger.endMin;
    const pivot=edge+(before?-delay:delay);
    const start=before?(duration?pivot-duration:endpoint):pivot;
    const end=before?pivot:(duration?pivot+duration:endpoint);
    if(end<=start || end-start>1440)return pending("The end must follow the start. Check the hours or replace this date.");
    function block(a,b) {
      const delta=Math.floor(a/1440);
      return {startMin:a-delta*1440,endMin:b-delta*1440,delta,trigger};
    }
    const gap=delay&&reserve?block(Math.min(edge,pivot),Math.max(edge,pivot)):null;
    return {blocks:[block(start,end),...extra],gap,trigger};
  }
  function resolve(rules,from,until,fixedAt) {
    const days=Object.fromEntries(range(from,until).map(date=>[date,{date,entries:[],issues:[],skipped:[]}]));
    const dates=range(offset(from,-2),offset(until,2));
    for (const r of rules) {
      for (const date of dates) {
        const result=plan(r,date,r.relative&&fixedAt?.(date));
        if(result.pending)days[date]?.issues.push({id:r.id,label:r.label,reason:result.pending});
        if(result.skipped||r.relative&&r.changes?.[date]?.mode==="off")days[date]?.skipped.push(r.id);
        for (const b of result.gap?[...result.blocks,result.gap]:result.blocks) {
          if (!validBlock(b)) throw new RangeError("Check shift times before scheduling.");
          const gap=b===result.gap, start=b.delta?offset(date,b.delta):date;
          const item={...b,id:r.id,label:gap?"Travel · "+r.label:r.label,kind:gap?"other":r.kind,
            origin:date,startDate:start,shift:b,gap,fallback:!!result.fallback};
          days[start]?.entries.push({...item,endMin:Math.min(1440,b.endMin)});
          if (b.endMin>1440) days[offset(start,1)]?.entries.push({...item,startMin:0,endMin:b.endMin-1440});
        }
      }
    }
    for (const d of Object.values(days)) {
      d.entries=d.entries.filter(b=>!b.gap || !d.entries.some(a=>!a.gap&&a.kind==="other"&&
        a.startMin<=b.startMin&&a.endMin>=b.endMin));
      d.entries.sort((a,b)=>a.startMin-b.startMin||a.endMin-b.endMin||a.label.localeCompare(b.label));
      d.blocked=union(d.entries);
      d.workMin=minutes(union(d.entries.filter(b=>b.kind==="work")));
    }
    return days;
  }
  function gaps(ranges,from,until) {
    const gaps=[];
    for(const d of range(from,until)) {
      if(ranges.some(r=>r.from<=d&&d<=r.until)) continue;
      if(gaps.length&&offset(gaps.at(-1).until,1)===d) gaps.at(-1).until=d;
      else gaps.push({from:d,until:d});
    }
    return gaps;
  }
  function identity(value) {
    return (value||"").normalize("NFKC").toLowerCase().replace(/^([^,]+),\s*(.+)$/,"$2 $1").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  }
  return {identity,local,iso,validDate,offset,range,validBlock,applies,regular,original,actual,plan,correct,union,minutes,resolve,gaps};
});
