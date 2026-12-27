/* Local date arithmetic and the commitment ledger. An overnight block belongs
 * to its start date. Overrides act on whole shifts before splitting at midnight. */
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
      for(let s=from;s<=until;s=offset(s,1)) days.push(s);
    return days;
  }
  function validBlock({startMin:a,endMin:b}) {
    return Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<1440&&b>a&&b<=a+1440;
  }
  function regular(r,date) {
    const day=local(date).getDay();
    if (!r.days?.includes(day) || (r.from&&date<r.from) || (r.until&&date>r.until)) return [];
    if (r.anchor) {
      const sunday=s=>Date.parse(s)/86400000-local(s).getDay();
      if ((sunday(date)-sunday(r.anchor))%14) return [];
    }
    return r.blocks;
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
  function resolve(rules,from,until) {
    const days=Object.fromEntries(range(from,until).map(date=>[date,{date,entries:[]}]));
    for (const r of rules) {
      for (const date of range(offset(from,-1),until)) {
        for (const b of actual(r,date)) {
          if (!validBlock(b)) throw new RangeError("Check shift times before scheduling.");
          const item={...b,id:r.id,label:r.label,kind:r.kind,origin:date,shift:b};
          days[date]?.entries.push({...item,endMin:Math.min(1440,b.endMin)});
          if (b.endMin>1440) days[offset(date,1)]?.entries.push({...item,startMin:0,endMin:b.endMin-1440});
        }
      }
    }
    for (const d of Object.values(days)) {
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
  return {identity,local,iso,validDate,offset,range,validBlock,regular,original,actual,correct,union,minutes,resolve,gaps};
});
