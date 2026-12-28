import assert from "node:assert/strict";
import {parseNote} from "./note-import.mjs";
import W from "./work.js";
import S from "./schedule.js";

const parse=text=>parseNote(text.split("\n").map(text=>({text,place:"Note"})),W).items;
const sentence="I work Mon-Fri for 4 hours, 30 minutes after my last class of each day.";
const [job]=parse(sentence);
assert.equal(job.kind,"work");
assert.deepEqual(job.days,[1,2,3,4,5]);
assert.deepEqual(job.relative,{before:false,which:"last",delay:30,duration:240,reserve:null,endpoint:null});
for(const variant of [
  "Weekdays I start work half an hour after my last class. I work four hours.",
  "Weekdays I start work half an hour after my last class.\nI work four hours.",
  "I work Mon. through Fri. for four hours, thirty minutes after my last class.",
  "I work for four hrs starting 30 minutes after my last class on weekdays.",
  "30 mins after my last class on weekdays I work for 4 hours."
])assert.deepEqual(parse(variant)[0].relative,job.relative,variant);
const [before]=parse("On Tuesdays and Thursdays I work four hours right before my first class.");
assert.deepEqual(before.days,[2,4]);
assert.equal(before.relative.duration,240);
assert.equal(before.relative.before,true);
const [finish]=parse("I finish work 30 minutes before my first class on Fridays. My shift is 4 hours.");
assert.equal(finish.relative.delay,30);
assert.equal(finish.relative.duration,240);
const [until]=parse("I work right after my last class until 6 pm on weekdays.");
assert.equal(until.relative.endpoint,1080);
const [travel]=parse("I need 45 minutes to get home after my last class.");
assert.deepEqual([travel.kind,travel.relative.duration,travel.relative.delay],["other",45,0]);
const [pickup]=parse("I pick up my kids an hour after my last class.");
assert.equal(pickup.relative.delay,60);assert.equal(pickup.relative.duration,null);
assert.match(pickup.issues.join(" "),/free again/);
assert.equal(parse(sentence+" I only work on days I have class.")[0].relative.fallback,"skip");
assert.deepEqual(parse(sentence+" On weekdays with no classes I work 8 am to noon.")[0].relative.fallback,{startMin:480,endMin:720});
assert.equal(parse("I only work on days I have class.")[0].conditional,true);
const exception=parse(sentence.slice(0,-1)+", except on October 6, 2026.");
assert.deepEqual(exception[0].days,job.days);
assert.deepEqual(exception[1].dates,["2026-10-06"]);
assert.equal(exception[1].mode,"off");
assert.deepEqual(parse(sentence+" I commute Mondays 5 pm to 6 pm. Dentist Tuesday 5 am to 6 am. I prefer study on Fridays.").map(x=>x.kind),["work","other","other","study"]);
assert.equal(parse("Wednesdays I work 90 minutes after my last class for 4 hours and 30 minutes.")[0].relative.duration,270);
assert.equal(parse("I work four hours after class.")[0].relative.delay,null);
assert(parse("I work after lab on Tuesday.")[0].issues.length);
assert.equal(parse("I commute 45 minutes after my last class on Tuesdays.")[0].relative.duration,45);
assert.match(parse("I work whenever they call.")[0].issues.join(" "),/date/);
for(const t of ["My partner works","I might work","I no longer work","I don't work","I used to work","I canceled work","I prefer to work","I do my assignment"])
  assert(!parse(t+" weekdays for 2 hours after my last class.").some(p=>p.kind==="work"&&!p.issues.length),t);
assert.equal(parse("My class is on Tuesday at 3 pm.")[0].kind,"course");
assert.throws(()=>parse("!".repeat(5001)));
const meet=(day,startMin,endMin)=>({day,startMin,endMin});
const monday=[meet(1,660,720),meet(1,540,600)];
const meetings=[...monday,meet(2,780,870),meet(3,600,705),meet(4,780,870)];
const rule={...job,id:"job",relative:{...job.relative,reserve:true},changes:{}};
const cfg={year:2026,month:9,startDate:"2026-10-04",endDate:"2026-10-10",classes:[{code:"SCI",meetings},{code:"ART"}],commitments:[rule]};
const calculate=(r=rule,extra={})=>S.compute({...cfg,commitments:[r],...extra});
const week=res=>Object.values(res.calendar).slice(7,14);
const totals=res=>[week(res).reduce((sum,d)=>sum+d.workMin,0),W.minutes(week(res).flatMap(d=>d.blocked))];
const actual=res=>week(res).map(d=>d.entries.filter(e=>e.kind==="work").map(e=>[e.startMin,e.endMin]));
assert.deepEqual(actual(calculate()),[[],[[750,990]],[[900,1140]],[[735,975]],[[900,1140]],[],[]]);
assert(week(calculate())[5].issues.length);
const set=extra=>({...rule,relative:{...rule.relative,...extra}});
const fallback={startMin:480,endMin:720};
for(const [opts,mins] of [[{fallback:"skip"},[960,1080]],[{fallback},[1200,1320]],[{fallback,reserve:false},[1200,1200]]]){
  const res=calculate(set(opts));assert.deepEqual(totals(res),mins);
  for(const row of [...res.attendanceRows,...res.studyRows].filter(r=>!r.fixed))
    for(const b of res.calendar[W.iso(row.dateObj)].blocked)assert(row.startMin>=b.endMin||row.endMin<=b.startMin);
}
function study(reserve,startMin,minutes){
  const classes=[{code:"SCI",meetings:meetings.slice(0,3),customStudy:true,studySlots:[{day:1,startMin,minutes}]}];
  const row=calculate(set({reserve}),{classes}).studyRows.find(r=>r.dateObj.getDay()===1);
  return [row.startMin,row.endMin];
}
assert.deepEqual(study(true,780,60),[990,1050]);
assert.deepEqual(study(false,720,30),[720,750]);
const tue="2026-10-06",mon="2026-10-05";
meetings[2].endMin=915;
assert.deepEqual(actual(calculate())[2],[[945,1185]]);
assert.deepEqual(actual(calculate())[4],[[900,1140]]);
const replacement=W.correct(rule,[tue],"replace",[{startMin:1020,endMin:1200}]);
meetings[2].endMin=945;
assert.deepEqual(actual(calculate(replacement))[2],[[1020,1200]]);
assert.equal(calculate(replacement).calendar[tue].entries.length,1);
assert.deepEqual(actual(calculate(W.correct(replacement,[tue],"restore")))[2],[[975,1215]]);
assert.equal(calculate(W.correct(rule,[tue],"off")).calendar[tue].entries.length,0);
assert.equal(calculate(W.correct(rule,[tue],"add",[{startMin:300,endMin:360}])).calendar[tue].entries.length,3);
assert(calculate(set({fallback}),{classes:[]}).calendar[mon].issues.length);
assert.equal(calculate(set({fallback}),{classes:[{code:"ASYNC"}]}).calendar[mon].workMin,240);
assert(calculate(rule,{classes:[{code:"LAB",meetings,endDate:"2026-10-12"}]}).calendar["2026-10-13"].issues.length);
assert(calculate(rule,{classes:[{code:"LAB",meetings:[{...monday[0],endDate:"2026-10-04"}]}]}).calendar[mon].issues.length);
assert(calculate(rule,{month:8}).calendar["2026-09-07"].issues.length);
const conflict={id:"second",label:"Second",kind:"work",dated:{[mon]:[{startMin:705,endMin:780}]}};
const clash=calculate(rule,{commitments:[rule,conflict]});
assert.equal(clash.conflicts[0].minutes,15);assert(clash.calendar[mon].overlaps.length);
const commute={...conflict,kind:"other",dated:{[mon]:[{startMin:720,endMin:750}]}};
assert.equal(calculate(rule,{commitments:[rule,commute]}).calendar[mon].entries.length,2);
assert.equal(calculate(rule,{commitments:[W.correct(rule,[mon],"off"),commute]}).calendar[mon].entries.length,1);
const fixed={meetings:[meet(1,60,120)]};
assert.deepEqual(W.plan({...before,days:[1]},mon,fixed).blocks.map(b=>[b.delta,b.startMin,b.endMin]),[[-1,1260,1500]]);
assert(W.plan(until,mon,{meetings:[meet(1,1050,1125)]}).pending);
for(const date of ["2026-10-03","2026-10-31","2026-12-31"]){
  const next=W.offset(date,1);
  const carry=(rule,d,trigger,meeting)=>W.resolve([{...rule,days:[W.local(trigger).getDay()]}],d,d,
    day=>({meetings:day===trigger?[meeting]:[]}))[d].entries;
  assert.equal(carry(rule,next,date,meet(1,1260,1350))[0].endMin,180);
  assert.equal(carry(before,date,next,meet(1,60,120))[0].startMin,1260);
}
console.log("PASS class rules, reference week, overrides, pending, holidays, boundaries, overlap and study gaps");
