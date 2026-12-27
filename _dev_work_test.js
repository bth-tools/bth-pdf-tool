const assert = require("node:assert/strict");
const S = require("./schedule.js");
const block = (startMin,endMin) => ({startMin,endMin});
const rule = {id:"desk",label:"Desk",kind:"work",days:[1,2,3,4,5],from:"2031-12-01",until:"2031-12-15",
  blocks:[block(480,600),block(960,1080)],changes:{}};
const config = {year:2031,month:11,classes:[{code:"TEST",credits:2,customStudy:true,studySlots:[{day:5,startMin:480,minutes:120}]}],commitments:[rule]};
for (const day of ["12","15"]) rule.changes["2031-12-"+day]={mode:"replace",blocks:[block(780,1020)]};
const dec=S.compute(config);
const friday=d=>dec.studyRows.filter(r=>r.dateObj.getDate()===d).map(r=>[r.start,r.end]);
assert.deepEqual(friday(5),[["10:00a","12:00p"]]);
assert.deepEqual(friday(12),[["8:00a","10:00a"]]);
const W=require("./work.js");
const entries=Object.values(dec.calendar).flatMap(d=>d.entries);
assert.equal(entries.length,20);
assert.equal(W.minutes(entries),44*60);
const d="2031-12-12",dates=[d,"2031-12-15"];
assert.deepEqual(dec.calendar[d].blocked,[block(780,1020)]);
const extra=W.correct(rule,dates,"add",[block(1080,1140)]);
assert.deepEqual(W.actual(extra,d),[block(780,1020),block(1080,1140)]);
const off=W.correct(extra,dates,"off");
const other={id:"other",label:"Dentist",kind:"other",dated:{[d]:[block(600,660)]}};
assert.deepEqual(W.resolve([off,other],d,d)[d].blocked,[block(600,660)]);
assert.deepEqual(W.actual(W.correct(off,dates,"restore"),d),rule.blocks);
assert.deepEqual(W.actual({...rule,blocks:[block(0,60)]},d),[block(780,1020)]);
assert.deepEqual(W.union([block(10,40),block(30,60),block(90,120)]),[block(10,60),block(90,120)]);
const alternating={...rule,from:"",until:"",anchor:"2026-03-03"};
assert.equal(W.actual(alternating,"2026-03-10").length,0);
assert.equal(W.actual(alternating,"2026-03-17").length,2);
for(const start of ["2026-11-28","2026-12-31","2028-02-29"]) {
  const end=W.offset(start,1);
  const overnight={...rule,days:[],dated:{[start]:[block(1320,1800)]}};
  assert.deepEqual(W.resolve([overnight],start,start)[start].blocked,[block(1320,1440)]);
  assert.deepEqual(W.resolve([overnight],end,end)[end].blocked,[block(0,360)]);
}
const fixed={year:2027,month:1,classes:[{code:"ART 101",meetings:[{day:3,startMin:915,endMin:1015}]}],
  commitments:[{...rule,days:[],dated:{"2027-02-03":[block(960,1080)]}}]};
assert.deepEqual(S.compute(fixed).conflicts.map(c=>c.minutes),[55]);
fixed.commitments[0].dated["2027-02-03"][0].startMin=1015;
assert.equal(S.compute(fixed).conflicts.length,0);
assert.equal(S.compute(fixed).attendanceRows[0].end,"4:55p");
assert.deepEqual(S.compute({...config,commitments:[]}).studyRows,S.compute({...config,commitments:undefined}).studyRows);
assert.deepEqual(W.gaps([{from:"2026-11-16",until:"2026-11-30"}],"2026-11-01","2026-11-28"),[{from:"2026-11-01",until:"2026-11-15"}]);

(async()=>{
  const {parseWork,csv}=await import("./work-import.mjs");
  const {reconcile}=await import("./work-review.mjs");
  const read=text=>parseWork([{place:"Sheet",rows:csv(text)}]);
  const roster=read("Employee,2027-02-03,2027-02-04\nLee,8 AM - noon,off\nKim,off,1 PM - 5 PM");
  assert.deepEqual(roster.people,["Lee","Kim"]);
  assert.deepEqual(roster.rows.map(r=>[r.startMin,r.endMin]),[[480,720],[780,1020]]);
  for(const line of ["01/02/27,08:00,10:00","2027-01-02,8:00,9:00","2027-01-02,12:00 PM,","2027-01-02,8 AM,8 AM"])
    assert(read("Date,Start,End\n"+line).rows[0].issues.length);
  assert.equal(read("Date,Hours\n2027-01-02,6").rows[0].startMin,null);
  const shifts=read("Date,Start,End,Start,End\n2027-04-04,8 AM,10 AM,4 PM,6 PM").rows;
  assert.equal(shifts.length,2);
  const week=read("Week of 2027-02-01\nName,Monday,Tuesday\nJo,8 AM - 12 PM,off\nJay,off,2 PM - 5 PM");
  assert.deepEqual(week.rows.map(r=>r.date),["2027-02-01","2027-02-02"]);
  const names=parseWork([{place:"Page 1",text:"Employee Date Start End\nJo 2027-02-02 8 AM 12 PM\nJay 2027-02-02 2 PM 5 PM"}]);
  assert.deepEqual(names.people,["Jo","Jay"]);
  const pay=parseWork([{text:"Work Period\n01/02/2027 - 01/03/2027\nDaily Work Hours\n01/01/2027 08:00 am - 12:00 pm 04:00\n01/02/2027 08:00 am - 12:00 pm 04:00"},
    {text:"Date Start Stop\n01/03/2027 10:00 am - 12:00 pm 02:00\nCurrent Hours 06:00\nReconciled Hours 06:00"}]);
  assert.deepEqual([pay.rows.length,pay.visibleMin,pay.control],[2,600,360]);
  const source={file:"file",place:"sheet",type:"Reported"};
  const proposal={id:rule.id,label:rule.label,index:0,rows:[{date:d,...block(600,720),source}]};
  const review=(a,decisions=new Map())=>reconcile(W,a,[proposal],decisions);
  const q=review([rule]).questions[0];
  assert.deepEqual(W.actual(review([rule]).next[0],d),[block(780,1020)]);
  for(const [choice,n] of [["keep",240],["add",360],["replace",120]]) {
    const next=review([rule],new Map([[q.id,choice]])).next;
    assert.equal(W.minutes(W.actual(next[0],d)),n);
    if(choice==="replace")assert.equal(review(next).duplicates,1);
  }
  console.log("PASS: date overrides, split shifts, overlap, alternate weeks, boundaries, roster, payroll, revisions");
})().catch(e=>{console.error(e);process.exitCode=1;});
