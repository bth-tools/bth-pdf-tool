// Conservative, local interpretation. Proposals and excerpts live only in review.
const weekdays = /\b(?:sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday|rs|r)?|fri(?:day)?|sat(?:urday)?)s?\b/gi;
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const datesRE = /\b(?:\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}(?:\/\d{4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)\b/gi;
const clockRE = /\b(?:noon|midnight|(?:[01]?\d|2[0-3])(?::[0-5]\d)?(?:\s*[ap]m|[ap])|(?:[01]\d|2[0-3]):[0-5]\d)\b/gi;
const course = /\b(?:class(?:es)?|course|workshop|lecture|reflection|lab|seminar|approved hours)\b/i;
const job = /\b(?:work(?:ing|ed|s)?|job|shifts?|clock (?:in|out)|on duty)\b/i;
const other = [
  ["Appointment",/\b(?:appointments?|appts?|clinic|doctor|dentist|therapy)\b/i],
  ["Pickup",/\bpick[ -]?up\b/i],
  ["Childcare",/\b(?:kids?|child(?:ren)?|child[ -]?care|babysit(?:ting)?|daycare)\b/i],
  ["Commute",/\b(?:commut\w*|travel|drive|bus ride|leave for|get there)\b/i],
  ["Family",/\b(?:family|dinner|caregiving|care for)\b/i],
  ["Unavailable",/\b(?:busy|blocked|unavailable|not available|(?:can't|cannot|unable to|can not) (?:attend|study))\b/i]
];
const normalize = text => text.replace(/[’‘]/g,"'").replace(/[–—−]/g,"-")
  .replace(/([ap])\.?\s*m(?![a-z])/gi,"$1m")
  .replace(/(\d)\s+in the morning/gi,"$1 am").replace(/(\d)\s+in the (?:evening|afternoon)/gi,"$1 pm")
  .replace(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\s+(\d{1,2})\s*-\s*(\d{1,2}),?\s+(\d{4})\b/gi,"$1 $2, $4 through $1 $3, $4")
  .replace(/\bMWF\b/gi,"Mon Wed Fri").replace(/\bTTh\b/gi,"Tue Thu")
  .replace(/\bM-F\b/gi,"Mon-Fri").replace(/\b(mon|tues?|wed|thurs?|fri|sat|sun)\.(?=\s*(?:-|through|to|thru|and|for|at|from|,|\d))/gi,"$1")
  .replace(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ](hour|minute)\b/gi,"$1 $2")
  .replace(/\s+/g," ").trim();

function daysIn(text) {
  if (/\bweekdays?\b/i.test(text)) return [1,2,3,4,5];
  if (/\bweekends?\b/i.test(text)) return [0,6];
  if (/\b(?:daily|every day)\b/i.test(text)) return [0,1,2,3,4,5,6];
  const matches = [...text.matchAll(weekdays)], days = new Set();
  let previous;
  for (const match of matches) {
    const day = ["sun","mon","tue","wed","thu","fri","sat"].indexOf(match[0].slice(0,3).toLowerCase());
    if (previous && /^\s*(?:-|to|through|thru)\s*$/i.test(text.slice(previous.end,match.index)))
      for(let d=previous.day;d!==day;d=(d+1)%7) days.add(d);
    days.add(day);
    previous = {day,end:match.index+match[0].length};
  }
  return [...days].sort();
}

function dateIn(raw,year) {
  if (/^\d{4}-/.test(raw)) return raw;
  const [a,b,c] = raw.replace(/(\d)(st|nd|rd|th)/i,"$1").split(/[.,/ ]+/);
  const m = Number(a) || months.indexOf(a.slice(0,3).toLowerCase())+1;
  return [c||year,String(m).padStart(2,"0"),b.padStart(2,"0")].join("-");
}
function minute(raw) {
  if (/noon/i.test(raw)) return 720;
  if (/midnight/i.test(raw)) return 0;
  const [_,h,m,ap] = /^(\d+)(?::(\d\d))?\s*([ap])?/i.exec(raw);
  if (ap && (+h<1 || +h>12) || !ap && +h>0 && +h<=12 && h[0]!=="0") return null;
  return (ap ? +h%12+(/p/i.test(ap)?12:0) : +h)*60+(+m||0);
}

// Class timing is a modifier of a commitment. Keep clock times separate
// from the duration tokens on either side of the class reference.
function amounts(text) {
  const words="zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
  const expanded=text.toLowerCase().replace(/\b(?:half (?:an? )?|a half[- ])(?:hour|hr)\b/g,"30 minutes")
    .replace(/\b(?:a quarter of an hour|quarter hour)\b/g,"15 minutes")
    .replace(/\b(thirty|forty|fifty|sixty|ninety)\b/g,w=>({thirty:30,forty:40,fifty:50,sixty:60,ninety:90})[w])
    .replace(/\b(?:an?|one) (hour|hr)\b/g,"1 $1")
    .replace(/\b[a-z]+\b/g,w=>words.includes(w)?String(words.indexOf(w)):w);
  const found=[...expanded.matchAll(/\b(\d{1,5})\s*(hours?|hrs?|h|minutes?|mins?|m)\b(?:\s+(?:and\s+)?(\d{1,3})\s*(?:minutes?|mins?|m)\b)?/g)];
  return found.map(m=>({
    minutes:+m[1]*(m[2][0]==="h"?60:1)+Number(m[3]||0),
    lead:expanded.slice(0,m.index).trimEnd(),tail:expanded.slice(m.index+m[0].length).trimStart()
  }));
}
const reference=/\b(after|before)\s+(?:(?:my|the|our|school|very|first|last|earliest|latest|final|scheduled|fixed|morning|afternoon|online)\s+)*(?:class(?:es)?|lecture|meeting)\b/i;
const noClass=/\b(?:no classes?|without (?:a )?class(?:es)?|don['’]t have class|class[- ]free|only work on days I have class)\b/i;
function classTiming(text,times,issues) {
  const ref=text.match(reference);
  const before=ref[1].toLowerCase()==="before";
  const which=/\b(first|earliest)\b/i.test(ref[0])?"first":/\b(last|latest|final)\b/i.test(ref[0])?"last":"";
  if(!which)issues.push("Which class do you mean? Choose the first or last if you have more than one.");
  const spans=amounts(text);
  let delay=0,duration=null,endpoint=null;
  for(const span of spans) {
    const adjacent=/^(?:after|before)\b/.test(span.tail)||/^(?:later|earlier)\b/.test(span.tail);
    const length=/\b(for|lasts?|lasting|is|duration of)$/.test(span.lead)||/^(?:to (?:get|go|drive|travel|commute)|shift\b)/.test(span.tail);
    if(adjacent&&!length) {
      if(spans.length===1&&!times.length&&!/\b(?:start|finish|end|begin|clock|pick|pickup|leave|commute|travel|drive)\w*\b/i.test(text)) {
        issues.push("Does the commitment last "+span.minutes+" minutes or start that much later? Enter the length and the gap separately.");
        delay=null;
      } else if(/\b(?:commute|travel|drive)\s*$/.test(span.lead))duration=span.minutes;
      else delay=span.minutes;
    } else if(duration!==null)issues.push("Check which length applies to this shift.");
    else duration=span.minutes;
  }
  if(times.length) {
    endpoint=times[0];
    if(times.length>1||duration||!/\b(until|till|to|from|ends? at|starts? at)\b/i.test(text))
      issues.push("Check which time is fixed and which depends on your class.");
    duration=null;
  }
  if(delay!==null&&duration==null&&endpoint==null)issues.push(before?"When does this start? Enter a length or start time.":"When are you free again? Enter a length or end time.");
  if(/\b(?:about|around|roughly|approximately|usually|sometimes)\b/i.test(text))issues.push("Are these the hours you want to reserve?");
  if(/\b(?:except|unless|either|or|sometimes)\b/i.test(text))issues.push("Check which dates and times this rule covers. Enter exceptions separately.");
  return {before,which,delay,duration,endpoint,reserve:delay?(/\b(?:drive|travel|commute)\b/i.test(text)?true:null):false};
}

// A short follow-up can describe the same shift. Never join two timed jobs.
function linkClauses(parts) {
  const out=[];
  for(const part of parts) {
    const prev=out.at(-1);
    if(prev && ((reference.test(prev)&&!/\b(?:until|till)\b/i.test(prev)&&
        /^(?:I work(?: for)?|(?:my |the )?shift (?:is|lasts)|it lasts|for)\s+/i.test(part)&&
        amounts(part).length===1&&!daysIn(part).length&&!reference.test(part)&&!part.match(clockRE)) ||
        (job.test(prev)&&amounts(prev).length===1&&!reference.test(prev)&&
        /^(?:I (?:start|finish|end)|(?:my |the )?shift (?:starts|ends)|starting|ending)/i.test(part)&&reference.test(part))))
      out[out.length-1]+=" "+part;
    else out.push(part);
  }
  return out;
}

export function parseNote(lines,W) {
  if(lines.reduce((n,l)=>n+l.text.length,0)>60000)throw Error("Split this note into shorter files.");
  const items=[], names=new Set();
  let lastDays=[], lastKind, pending, section="";
  function propose(line,excerpt,extra) {
    if(items.length>=300)throw Error("Shorten the note.");
    items.push({place:line.place,excerpt:excerpt.slice(0,400),ocr:!!line.ocr,issues:[],...extra});
  }
  // Join a wrapped duration or an adjacent follow-up paragraph only when
  // both pieces refer to one shift. Retain uncertainty from either line.
  const joined=[];
  for(const line of lines){
    if(line.text.length>5000)throw Error("Shorten long paragraphs.");
    const last=joined.at(-1);
    if(last&&!line.warning&&!last.warning&&!line.columns&&!last.columns&&last.text.length+line.text.length<5000&&
      (linkClauses([last.text.trim(),line.text.trim()]).length===1||
       (job.test(last.text)&&!reference.test(last.text)&&!/[.!?]$/.test(last.text.trim())&&reference.test(line.text)&&
        !job.test(line.text)&&!other.some(([,pattern])=>pattern.test(line.text))))){
      last.text+=" "+line.text;
      last.place+=" + "+line.place;
      last.ocr||=line.ocr;
    }else joined.push({...line});
  }
  for (const [i,line] of joined.entries()) {
    const raw=line.text.trim();
    if (line.warning || !raw && line.ocr) {
      propose(line,raw,{kind:"other",label:"Other",issues:[line.warning||"Unreadable image. Transcribe it or enter details."]});
      continue;
    }
    if (!raw) continue;
    const named=raw.match(/^(?:student(?: name)?|name|employee)\s*[:\-]\s*(.+)$/i);
    if (named || i===0 && /^\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+){1,3}$/u.test(raw) &&
        !job.test(raw) && !daysIn(raw).length && !/study|family|childcare|schedule|note|time|appointment|commitment|unavailable|circumstance/i.test(raw)) {
      names.add(W.identity(named?.[1]||raw));
      continue;
    }
    if (/^(work|job|shifts?|childcare|commute|study preferences?|family time|appointments?)\s*:?$/i.test(raw)) {
      section=raw;
      continue;
    }
    const header=line.columns?.join(" ")||"";
    const context=section||line.heading||header;
    const normalized=normalize(raw);
    // Keep a table row's category next to its details, even across runs.
    const clauses=line.columns && /\bstudy\b/i.test(raw.split("\t")[0])?[normalized]:normalized.replace(/([ap]m)\.(?=\s+(?:and|to|until|through|commute|on|for|because)\b)/g,"$1").split(/(?<=[.!?])\s+|[•\n]|;\s*|,?\s+(?:and|but)\s+(?=(?:I |my |childcare|pickup|family|an? appointment|commut|work\b))/i);
    const linkedClauses=linkClauses(clauses);
    for (let text of linkedClauses) {
      text=text.trim();
      if(!text)continue;
      // Keep exceptions out of the series bounds. Let the student choose
      // the affected schedule in the same review as the new rule.
      const exception=text.match(/^(.+?)\s*,?\s+except (?:on )?(.+)$/i);
      if(exception&&job.test(exception[1])&&reference.test(exception[1])&&exception[2].match(datesRE)){
        const change=exception[2];
        const justDate=!change.replace(datesRE,"").replace(/[.,\s]/g,"");
        linkedClauses.push("Work "+change+(change.match(clockRE)?" instead":justDate?" off":" (check exception)"));
        text=exception[1];
      }
      const info=(kind="context")=>propose(line,text,{kind});
      if (/\b(?:assignment|homework|coursework|class project|work on (?:my |a )?(?:paper|report|project|essay|classwork))\b/i.test(text)){info("course");continue;}
      if (/\b(?:won't work|can't work|not going to work|won't be working|not scheduled to work|worked at my old|previously worked|\w+'s (?:hours|work|shift)|\w+ works|not work|cannot work|couldn't work|did not have a shift)\b/i.test(text)){info();continue;}
      if (/^it(?: is|\'s) only that\b/i.test(text) || /\b(?:used to|no longer|former|quit|stopped working|last year|previous job|don't work|do not work|not working|not scheduled|didn't work|did not work|no (?:work|job|shift|childcare|appointment)|cancelled|canceled|isn't a problem|stay the same|not a problem|never work)\b/i.test(text) ||
          /\b(?:my |our )?(?:sister|brother|partner|husband|wife|mother|father|roommate|friend|mom|dad)(?:'s)? (?:job|shift|work|has|is)/i.test(text) ||
          /\b(?:he|she|they) works?\b/i.test(text)) { info();continue; }
      const restriction=/can't study|cannot study|unavailable|not available|unable to study|can not study/i.test(text);
      if (!restriction && /\b(?:study|studying|available|free(?! days? (?:I )?work)|like to do|prefer)\b/i.test(text) && !noClass.test(text)&& !/\b(?:class time|workshop)\b/i.test(text)) {
        info("study");continue;
      }
      let label=other.find(([,pattern])=>pattern.test(text))?.[0];
      if(label==="Unavailable" && job.test(text) && line.columns && job.test(raw.split("\t")[0]))label=null;
      if (/watch them|kids|childcare/i.test(text)&&label==="Pickup")label="Childcare";
      const clocks=text.split(/\binstead of\b/i)[0];
      const times=[...clocks.matchAll(clockRE)].map(m=>minute(m[0]));
      // Do not turn the end of “8 to 11 am” into a start time.
      if(times.length===1 && /\b\d{1,2}(?::\d\d)?\s*(?:-|to|until)\s*(?:noon|midnight|\d{1,2}(?::\d\d)?\s*[ap]m?)\b/i.test(clocks)) times.unshift(null);
      const found=[...text.matchAll(datesRE)];
      const year=text.match(/\b\d{4}\b/)?.[0];
      let dates=found.map(m=>dateIn(m[0],year));
      const invalid=dates.some(d=>!W.validDate(d));
      dates=dates.filter(W.validDate);
      let days=daysIn(text);
      const range=found.length===2 && /^\s*(?:-|through|to|until|thru)\s*$/i.test(text.slice(found[0].index+found[0][0].length,found[1].index));
      const alternate=/every (?:other|second)|alternate|biweekly/i.test(text);
      const same=/same days?|those days?|go back|again/i.test(text);
      const mode=/\boff\b/i.test(text)?"off":/instead|replac|changed to/i.test(text)?"replace":/also|extra|additional shift/i.test(text)?"add":"";
      const conditional=noClass.test(text)&&(job.test(text)||!!times.length);
      if(/\b(?:get home|go home|get to work)\b/i.test(text)&&reference.test(text))label="Travel";
      const linked=reference.test(text)&&(label||job.test(text)||job.test(context));
      const uncertainClass=!linked&&!conditional&&job.test(text)&&course.test(text)&&!label;
      if (!uncertainClass&&!linked && !conditional && !label && course.test(text)) { info("course");continue; }
      if (!days.length && same) days=lastDays;
      if (!days.length && !found.length && label && times.length && clauses.length>1 && text!==clauses[0] &&
          /\band\s+(?:childcare|pickup|family|commut)/i.test(normalized))days=lastDays;
      let kind=label?"other":job.test(text)||conditional?"work":same||mode?lastKind:null;
      if(!kind && (days.length||dates.length||times.length)) {
        label=other.find(([,pattern])=>pattern.test(context))?.[0];
        kind=label?"other":job.test(context)?"work":null;
        if (!kind && /study/i.test(context)){info("study");continue;}
      }
      if(!uncertainClass&&!linked&&!conditional&&!times.length && mode!=="off" && !/\b(?:whenever|on call|evenings?|mornings?|afternoons?|night|might|unsure|\d+ to \d+)\b/i.test(text)) {
        if (dates.length && kind && /\b(?:both|shifts?)\b/i.test(text)) {
          pending={dates,kind,line,text};
          continue;
        }
        if(!days.length&&!found.length&&!/\d\s*-\s*\d/.test(text) && (!kind||line.columns||/\b(?:student|hours|test|schedule|shifts|note|weekdays|days)\b/i.test(text))) {
          info();continue;
        }
        if((line.columns || /^student\b/i.test(text)) && !/\d/.test(text)){info();continue;}
      }
      if(pending && kind===pending.kind && !dates.length && /both|those|these/i.test(text)){
        dates=pending.dates;text=pending.text+" "+text;pending=null;
      }
      const issues=[];
      if(uncertainClass)issues.push("Is this a shift or course activity? For a shift, check how the class affects its times.");
      if(/\b(?:maybe|sometimes|might|possibly|unsure|approx|about|or)\b/i.test(text) && times.length>2)
        issues.push("Are these separate blocks or alternatives?");
      if(!kind)issues.push("Is this work, another restriction or neither?");
      kind ||= "other";
      label ||= kind==="work"?"Work":"Other";
      const relative=/\b(?:this|next|last) (?:sun|mon|tue|wed|thu|fri|sat)|\b(?:tomorrow|today|yesterday)\b/i.test(text);
      if (invalid || relative && !dates.length) {issues.push("Enter the complete date and year.");days=[];}
      if (/\b(?:might|maybe|may (?:have|work|be)|could|possible|tentative|probably|not sure|sometimes|depends|possibly|except|if called)\b/i.test(text))
        issues.push("Does this restriction apply?");
      if (found.some(m=>/^\d{1,2}\//.test(m[0]))) issues.push("Check the month and day.");
      let from="",until="",anchor="";
      if (alternate || range && days.length || days.length && /\b(?:starting|beginning|effective|until|through)\s*$/i.test(text.slice(0,found[0]?.index)) && dates.length) {
        if(alternate)anchor=dates[0]||"";
        if(dates.length===1 && /\buntil\b/i.test(text))until=dates[0];
        else [from="",until=""]=dates;
        dates=[];
        if(alternate&&!anchor)issues.push("Choose a date in an active week.");
      } else if (dates.length) {
        if (days.length && dates.some(d=>!days.includes(W.local(d).getDay()))) issues.push("Weekday and date disagree.");
        days=[];
        if(range && dates.length===2) {
          if(Date.parse(dates[1])-Date.parse(dates[0])>366*86400000 || dates[0]>dates[1]){
            dates=[];issues.push("Check the date range.");
          } else dates=W.range(...dates);
        }
      }
      if(conditional){
        const skip=/only work/i.test(text);
        const fallback=skip?"skip":{startMin:times[0],endMin:times[1]};
        const options=items.filter(p=>p.relative&&p.kind==="work"&&days.every(d=>p.days.includes(d)));
        if(!issues.length&&options.length===1&&(skip||W.validBlock(fallback))&&
            (!days.length||String(days)===String(options[0].days))&&!dates.length){
          const parent=options[0];
          if(parent.relative.fallback)parent.issues.push("Check which hours apply when there is no class.");
          parent.relative.fallback=fallback;
          parent.excerpt+=" "+text;parent.ocr||=!!line.ocr;
          continue;
        }
        issues.push("Which job does this apply to? Choose a class-based schedule or add its shift hours first.");
        propose(line,text,{kind:"work",label:"Work",days,dates,blocks:[],conditional:true,fallback,issues});
        continue;
      }
      if(linked){
        const relative=classTiming(text,times,issues);
        if(dates.length){
          days=[...new Set(dates.map(d=>W.local(d).getDay()))].sort();
          from=[...dates].sort()[0];until=[...dates].sort().at(-1);
          if(Date.parse(until)-Date.parse(from)>366*86400000||W.range(from,until).filter(d=>days.includes(W.local(d).getDay())).length!==dates.length)
            issues.push("Check the repeat dates and exclude any extra days.");
        }
        if(!days.length)issues.push("Which days does this apply to?");
        lastDays=days;lastKind=kind;
        propose(line,text,{kind,label,days,dates:[],from,until,anchor,alternate,blocks:[],relative,issues});
        continue;
      }
      if(/whenever|on call/i.test(text))issues.push("Enter each shift by date when you know the start and end times.");
      if(mode==="off"&&!dates.length)issues.push("Which specific date is off?");
      if(!days.length&&!dates.length)issues.push("Which days or dates?");
      const blocks=[];
      if(mode!=="off") for(let j=0;j<times.length||j===0;j+=2){
        const startMin=times[j]??null,finish=times[j+1]??null;
        const endMin=finish!=null && startMin!=null && finish<startMin?finish+1440:finish;
        if(startMin===null)issues.push("Check both times, including AM or PM.");
        else if(endMin===null)issues.push("What time does "+label.toLowerCase()+" end?");
        else if(endMin>=1440)issues.push("Check that this ends the next day.");
        blocks.push({startMin,endMin});
      }
      if (blocks.some((b,i)=>W.validBlock(b)&&blocks.slice(0,i).some(a=>W.validBlock(a)&&b.startMin<a.endMin&&a.startMin<b.endMin)))
        issues.push("These times overlap. Check which blocks apply.");
      if (days.length) lastDays=days;
      lastKind=kind;
      propose(line,text,{kind,label,days,dates,blocks,from,until,anchor,alternate,mode:kind==="other"&&mode==="add"?"":mode,issues});
    }
  }
  if(pending)propose(pending.line,pending.text,{kind:pending.kind,label:"Work",dates:pending.dates,issues:["Enter both times."]});
  // Group repeated descriptions of one pattern, keeping separate time blocks.
  const grouped=[];
  for(const item of items) {
    const match=!item.relative&&item.days?.length && !item.issues.length && grouped.find(p=>!p.relative&&
      p.kind===item.kind && p.label===item.label && String(p.days)===String(item.days) &&
      p.from===item.from && p.until===item.until && p.anchor===item.anchor && !p.issues.length && !p.mode && !item.mode);
    if(!match){grouped.push(item);continue;}
    if(item.blocks.some(b=>match.blocks.some(a=>a.startMin<b.endMin&&b.startMin<a.endMin&&
        (a.startMin!==b.startMin||a.endMin!==b.endMin)))){
      item.issues.push("This overlaps a different statement. Check which hours apply.");
      grouped.push(item);
      continue;
    }
    match.ocr ||= item.ocr;
    match.excerpt=(match.excerpt+" / "+item.excerpt).slice(0,400);
    if(match.place!==item.place)match.place+=" + "+item.place;
    for(const b of item.blocks)if(!match.blocks.some(a=>a.startMin===b.startMin&&a.endMin===b.endMin))match.blocks.push(b);
  }
  return {items:grouped,names:[...names]};
}
