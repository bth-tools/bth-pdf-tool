import assert from "node:assert/strict";
import {parseNote} from "./note-import.mjs";
import {wordNote} from "./word-note.mjs";
import W from "./work.js";

const parse=text=>parseNote(text.split("\n").map((text,i)=>({text,place:"Line "+i})),W);
const entries=text=>parse(text).items.filter(x=>["work","other"].includes(x.kind));
const times=p=>p.blocks.map(b=>[b.startMin,b.endMin]);
const student=parse("Student: Morgan Jay\nI prefer studying HIST 202 Tuesdays at 5 pm.\n"+
  "• Family time Tue-Thu 4:15 pm until 5:30 pm.\n• Work MWF 7 am-9 am and 1 pm to 4 pm.");
assert.deepEqual(student.names,["morgan jay"]);
const [study,family,job]=student.items;
assert.equal(study.kind,"study");
assert.equal(study.blocks,undefined);
assert.deepEqual(family.days,[2,3,4]);
assert.deepEqual(times(family),[[975,1050]]);
assert.deepEqual(job.days,[1,3,5]);
assert.deepEqual(times(job),[[420,540],[780,960]]);
const [alt]=entries("I work every other Friday 10 pm to 6 am starting October 9, 2026.");
assert.equal(alt.anchor,"2026-10-09");
assert.deepEqual(times(alt),[[1320,1800]]);
assert.equal(W.actual(alt,"2026-10-16").length,0);
assert.equal(W.actual(alt,"2026-10-23").length,1);
assert(entries("Work alternate Tuesdays 9 am to noon")[0].issues.length);
const [range]=entries("Childcare October 9 through October 11, 2026, 2 pm to 4 pm");
assert.deepEqual(range.dates,["2026-10-09","2026-10-10","2026-10-11"]);
const [weeks]=entries("Work Mondays from 2026-10-01 through 2026-10-31 13:00 to 16:00");
assert.deepEqual([weeks.from,weeks.until,weeks.days],["2026-10-01","2026-10-31",[1]]);
assert.deepEqual(times(weeks),[[780,960]]);
for(const line of ["My brother works Wednesday 9 am to noon.","I used to work Saturdays 8 am to 6 pm.",
  "I don't work on Thursdays.","I can study on Tue 3 pm to 5 pm.","Approved workshop Saturdays 1 pm to 2 pm."])
  assert.deepEqual(entries(line),[]);
for(const line of ["My shift this Friday is 7 am to 10 am.","Work Tuesdays 7 to 10.",
  "Pickup Mon 4 pm.","I might work Fridays from noon until 3 pm.","Appointment on October 1 at 10 am."])
  assert(entries(line)[0].issues.length,line);
const [normal,off,extra,replace]=entries("I work Sundays 7 am to noon.\nI'm off on 2026-10-04.\nI also work 2026-10-11 2 pm to 4 pm.\nI work 2026-10-18 3 pm to 4 pm instead.");
assert.deepEqual([normal.mode,off.mode,extra.mode,replace.mode],["","off","add","replace"]);
assert.deepEqual(entries("I work Fridays 8 am to 11 am and childcare 1 pm to 3 pm.").map(x=>[x.kind,x.days]),[["work",[5]],["other",[5]]]);
assert.equal(W.identity("Lee, Sam"),W.identity("Sam Lee"));
await assert.rejects(()=>wordNote(new Blob(["not a package"]),new AbortController().signal));
console.log("PASS: note types, altered names and times, split shifts, alternate nights, ranges, ambiguity, corrections and damaged package");
