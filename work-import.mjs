/* Pure text/table parser. A candidate is never a confirmed commitment. */
export function csv(text) {
  const sep=text.split(/\r?\n/)[0].includes("\t")?"\t":text.split(/\r?\n/)[0].includes(";")?";":",";
  const rows=[]; let row=[],value="",quoted=false;
  for(let i=0;i<=text.length;i++){
    const ch=text[i]??"\n";
    if(ch==='"') {
      if(quoted&&text[i+1]==='"'){value+='"';i++;}
      else quoted=!quoted;
    } else if(!quoted&&(ch===sep||ch==="\n")){
      row.push(value.trim());value="";
      if(ch==="\n"){if(row.some(Boolean))rows.push(row);row=[];}
    } else value+=ch;
  }
  if(quoted) throw Error("Check quotation marks or export the CSV again.");
  return rows;
}

const datePattern=/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i;
function dateValue(raw,us=false) {
  const value=raw.match(datePattern)?.[0]||"";
  let [y,m,d]=value.split(/[-/.]/);
  if(/^[a-z]/i.test(value)) {
    const fields=value.split(/[ ,]+/);
    y=fields[2];m=String("jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(fields[0].slice(0,3).toLowerCase())+1);d=fields[1];
  } else if(y.length!==4) {
    [m,d,y]=[y,m,d];
    if(!us && +m<=12 && +d<=12 && m!==d) return {date:"",issue:"Confirm month and day."};
  }
  const date=[y,m?.padStart(2,"0"),d?.padStart(2,"0")].join("-");
  return /^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date)
    ?{date}:{date:"",issue:"Enter the complete date and year."};
}
const hours=value=>{
  const m=/^(\d+):([0-5]\d)$/.exec(value);
  return m?+m[1]*60 + +m[2]:/^\d+(?:\.\d+)?$/.test(value)?Math.round(+value*60):null;
};
const timePattern=/\b(?:noon|midnight|(?:\d{1,2}:\d{2}|\d{1,2}(?=\s*[ap](?:\.?m)?\b))\s*(?:[ap]\.?(?:m\.?)?)?)/gi;
function clock(text) {
  const s=text.toLowerCase().replace(/[.\s]/g,"");
  if(s==="noon")return 720;
  if(s==="midnight")return 0;
  const m=/^(\d{1,2})(?::(\d\d))?([ap]m?)?$/.exec(s);
  if(!m || +m[2]>59 || +m[1]>23 || (m[3]&&(+m[1]<1||+m[1]>12)))return null;
  return (m[3]?+m[1]%12+12*Number(m[3][0]==="p"):+m[1])*60+(+m[2]||0);
}
function candidates(base,text,control=null,sece=false) {
  const found=text.replace(/([ap]m)(?=\d)/gi,"$1 ").match(timePattern)||[];
  const times=sece?found.filter(t=>/[ap]/i.test(t)):found;
  const suspect=sece&&found.length-times.length>1;
  const rows=[];
  for(let i=0;i<times.length||i===0;i+=2) {
    const pair=times.slice(i,i+2),issues=[...base.issues];
    if(suspect)issues.push("Check additional times without AM/PM.");
    const startMin=clock(pair[0]||""),finish=clock(pair[1]||"");
    const endMin=finish===null?null:finish<startMin?finish+1440:finish;
    if(startMin===null||endMin===null||endMin===startMin) issues.push("Check the start and end times or exclude this shift.");
    if(pair.some(t=>/^\s*(?:[1-9]|1[012]):\d\d\s*$/.test(t))&&!pair.some(t=>/^(?:[01]\d|2[0-3]):/.test(t)&&(+t.slice(0,2)>12||t[0]==="0")))
      issues.push("Check AM/PM.");
    if(endMin>=1440) issues.push("Check the next-day end.");
    if(/\[check cell\]|[?]/i.test(text)) issues.push("Check unreadable or formula cells.");
    rows.push({...base,startMin,endMin,issues});
  }
  if(control!=null&&rows.reduce((n,r)=>n+r.endMin-r.startMin,0)!==control)
    rows.forEach(r=>r.issues.push("Daily total differs. Check "+control/60+" h against the shifts."));
  return rows;
}
const clean=s=>s.replace(/[–—−]/g,"-").replace(/\s+/g," ").trim();
function period(text,us) {
  const re=new RegExp("("+datePattern.source+")\\s*(?:-|to|through)\\s*("+datePattern.source+")","i");
  const match=clean(text).match(re);
  if(!match) return null;
  const from=dateValue(match[1],us).date,until=dateValue(match[2],us).date;
  return from&&until&&until>=from?{from,until}:null;
}
function payroll(pages,text) {
  const prefix=text.split(/daily\s+work\s+hours/i)[0];
  const cover=period(prefix.split(/work\s+period/i).at(-1),true)||period(prefix,true);
  const result={cover,rows:[],type:"Reported",payroll:true,visibleMin:0};
  const total=/current\s+hours\s*:?\s*(\d+(?::\d\d|\.\d+)?)/i.exec(text)||
    /(?:total hours worked|total work hours|hours summary)\s*:?\s*(\d+(?::\d\d|\.\d+)?)/i.exec(text);
  result.control=total?hours(total[1]):null;
  let inside=false,done=false;
  for(const page of pages) {
    for(const line of page.text.split("\n")){
      const source=clean(line);
      if(/daily work hours/i.test(source)) inside=true;
      if(/current hours|approval (log|history)|pay summary|hours summary/i.test(source))done=true;
      if(!inside||done)continue;
      const match=source.match(datePattern);
      if(!match||match.index>5){
        if(page.ocr&&timePatternForPayroll().test(source))
          result.rows.push(...candidates({date:"",issues:["Unreadable work date. Check the source period."],place:page.place,source,person:"",type:result.type},source,null,true));
        continue;
      }
      const {date,issue}=dateValue(source,true);
      const tail=source.slice(match.index+match[0].length).replace(/^,?\s*(?:sun|mon|tue|wed|thu|fri|sat)\w*/i,"");
      if(/^[\s-]*$/.test(tail))continue;
      const issues=[issue,!cover&&"Missing work period. Check that this date belongs.",page.ocr&&"Verify recognized text."].filter(Boolean);
      const daily=tail.replace(timePatternForPayroll()," ").match(/\b\d+:\d\d\b/);
      const rows=candidates({date,issues,place:page.place,source,person:"",type:result.type},tail,daily?hours(daily[0]):null,true);
      result.visibleMin+=rows.reduce((s,b)=>s+(b.endMin&&b.startMin!=null?b.endMin-b.startMin:0),0);
      if(!date||!cover||date>=cover.from&&date<=cover.until) result.rows.push(...rows);
    }
  }
  return result;
}
function timePatternForPayroll(){return /\d{1,2}:\d\d\s*[ap]\.?m\.?/gi;}

const employee=/^(?:employee(?: name)?|staff(?: name)?|associate|worker|person|name)$/i;
const weekday=/\b(?:sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)\b/i;
const dayNames=["sun","mon","tue","wed","thu","fri","sat"];

// Plain PDF/OCR streams sometimes have no persistent column boundaries.
// Recover explicit day headings and name columns, retaining a review flag
// when whitespace alone had to establish the alignment.
function textCells(line,grid,header,who) {
  const cells=line.trim().split(/\t+|\s{2,}|\s*\|\s*/);
  const title=line.trim().match(/^(employee(?: name)?|name|staff|worker|associate)\s+/i);
  const heads=[...line.matchAll(new RegExp(datePattern.source,"gi"))];
  const weekdays=[...line.matchAll(new RegExp(weekday.source,"gi"))];
  const columns=heads.length?heads:weekdays;
  if(columns.length>=2&&!/\d:\d\d/.test(line)&&!period(line,false))
    return [...(title?[title[1]]:line.slice(0,columns[0].index).trim()?["Name"]:[]),...columns.map(m=>m[0])];
  if(cells.length>1&&(!grid.length||cells.length>grid.at(-1).i))return cells;
  if(grid.length) {
    const pattern=/(?:\b(?:off|closed)\b|\b\d{1,2}(?::\d\d)?\s*(?:[ap]m?)?\s*(?:-|–|to)\s*\d{1,2}(?::\d\d)?\s*(?:[ap]m?)?)/gi;
    const shifts=[...line.matchAll(pattern)];
    if(shifts.length)return [...(who===0?[line.slice(0,shifts[0].index).trim()]:[]),...shifts.map(m=>m[0])];
  }
  if(/\bdate\b/i.test(line)&&/\b(?:employee|name|staff|worker)\b/i.test(line))
    return line.trim().replace(/employee name/i,"Employee").split(/\s+/);
  if(who>=0&&header.length&&heads.length) {
    const date=heads[0][0],rest=line.replace(date,"");
    const name=rest.replace(timePattern,"").replace(/[-|]/g,"").trim();
    const values=rest.match(timePattern)||[];
    return header.map((h,i)=>i===who?name:/\bdate\b/i.test(h)?date:values.shift()||"");
  }
  return cells;
}
function gridDate(heading,start) {
  const day=heading.match(weekday);
  if(!day||datePattern.test(heading)||!start)return heading;
  const ref=new Date(start+"T00:00:00Z");
  const index=dayNames.indexOf(day[0].slice(0,3).toLowerCase());
  ref.setUTCDate(ref.getUTCDate()+(index-ref.getUTCDay()+7)%7);
  return ref.toISOString().slice(0,10);
}
const planned=/planned|scheduled/i;
const reported=/reported|actual|clock(?:ed)?|worked/i;
function typeOf(s,fallback) {return reported.test(s)?"Reported":planned.test(s)?"Scheduled":fallback;}

export function parseWork(pages) {
  const text=pages.map(p=>p.text??p.rows.map(r=>r.join("\t")).join("\n")).join("\n");
  const result=/daily\s+work\s+hours/i.test(text)&&/work\s+period|current\s+hours|timesheet view/i.test(text)?
    payroll(pages.map(p=>({...p,text:p.text??p.rows.map(r=>r.join(" ")).join("\n")})),text):general(pages,text);
  if(result.payroll&&result.control==null)result.rows.forEach(row=>row.issues.push("Couldn’t find a total. Compare the hours with the original timesheet."));
  if(!result.rows.length) result.rows.push({date:"",place:pages[0]?.place,source:"",person:"",type:result.type,
    issues:["No usable shifts found. Add the missing date and times or exclude."]});
  result.people=[...new Set(result.rows.map(r=>r.person).filter(Boolean))];
  return result;
}

function general(pages,text) {
  const us=/mm[/-]dd[/-]yyyy/i.test(text);
  const result={rows:[],cover:period(text,us),type:typeOf(text,"Unspecified")};
  let header=[],grid=[],who=-1,dateCol=-1,tot=-1,weekStart="";
  for (const page of pages) {
    if(page.rows) {header=[];grid=[];who=dateCol=tot=-1;weekStart="";}
    const lines=page.rows||page.text.split("\n");
    const before=result.rows.length;
    for (const line of lines) {
      let cells=page.rows?line:textCells(line,grid,header,who);
      cells=cells.map(clean);
      const source=cells.join(" | ");
      if(!source.trim())continue;
      if(/^(?:grand )?total(?: hours)?\s*[:| ]/i.test(source)) {
        const num=source.match(/(\d+(?::\d\d|\.\d+)?)\s*$/);
        if(num)result.control=hours(num[1]);
        continue;
      }
      if(/week (?:of|starting|beginning)/i.test(source)) {
        weekStart=dateValue(source,us).date;
        continue;
      }
      if(/(?:work|pay|reporting) period|printed on|generated on/i.test(source))continue;
      if(cells.length===1&&/^(employee|name|staff)\s+/i.test(source)&&/\bdate\b/i.test(source))cells=source.split(/\s+/);
      const heads=cells.map((s,i)=>({s,i})).filter(c=>datePattern.test(c.s)||weekday.test(c.s));
      if((heads.length>=2||heads.length===1&&cells.some(c=>employee.test(c)))&&!/\d:\d\d/.test(source)){
        grid=heads.map(c=>({...c,s:gridDate(c.s,weekStart||result.cover?.from)}));who=cells.findIndex(c=>employee.test(c));
        if(who<0&&heads[0].i>0)who=0;
        continue;
      }
      if(/\bdate\b/i.test(source)&&!datePattern.test(source)) {
        header=cells;grid=[];who=cells.findIndex(c=>employee.test(c));
        dateCol=cells.findIndex(c=>/\bdate\b/i.test(c));
        tot=cells.findIndex(c=>/^(total|hours|total hours|daily total)$/i.test(c));
        continue;
      }
      const person=who<0?"":cells[who]||"";
      const add=(rawDate,times,type,control,extra=[])=>{
        const {date,issue}=dateValue(rawDate,us);
        const issues=[issue,page.ocr&&"Verify recognized text.",who>=0&&!person&&"Check which person this belongs to.",
          date&&result.cover&&(date<result.cover.from||date>result.cover.until)&&"Outside the source period.",
          ...extra].filter(Boolean);
        result.rows.push(...candidates({date,source,header:grid.length?grid.map(c=>c.s).join(" | "):header.join(" | "),place:page.place,person,issues,type},times,control));
      };
      if(grid.length) {
        let parsed=false;
        for(const col of grid) {
          const val=cells[col.i]||"";
          if(!val||/^(off|[-–]+|closed)$/i.test(val))continue;
          parsed=true;
          add(col.s,val,result.type,null,[(!page.rows||cells.length<=grid.at(-1).i)&&"Check column alignment."]);
        }
        if(!parsed&&/\d:\d\d/.test(source))add("",source,result.type,null,["Check column alignment."]);
        continue;
      }
      if(!datePattern.test(source)&&!/\d:\d\d|\[check cell\]/.test(source)&&!page.rows)continue;
      if(!datePattern.test(source)&&dateCol<0&&!/\d:\d\d/.test(source)) continue;
      const dateText=cells[dateCol]||source;
      const control=hours(cells[tot]||"");
      const groups=new Map();
      const columnIssues=[];
      if(who>=0&&!page.rows)columnIssues.push("Check the employee and column alignment.");
      if(/\[check cell\]/.test(source))columnIssues.push("Formula, link or unreadable cell. Compare the source.");
      if(/\bbreak\b|\blunch\b/i.test(header.join(" ")))columnIssues.push("Check breaks. Enter separate shifts around each break.");
      if(header.some(h=>/\bend\b|stop|clock out/i.test(h)) && header.findIndex(h=>/\bend\b|stop|clock out/i.test(h))<header.findIndex(h=>/start|clock in/i.test(h)))
        columnIssues.push("Check start and end columns.");
      if(header.length>1&&cells.length>1){
        for(const [i,label] of header.entries()){
          if(i===dateCol||i===who||i===tot||!/(start|end|stop|begin|finish|in\b|out\b|shift|time)/i.test(label))continue;
          const type=typeOf(label,result.type);
          if(!groups.has(type))groups.set(type,[]);
          groups.get(type).push(cells[i]||"");
        }
      }
      if(groups.size) {
        for(const [type,parts] of groups) {
          if(groups.size>1&&!parts.some(Boolean))continue;
          add(dateText,parts.join(" "),type,control,[...columnIssues,groups.size>1&&"Choose scheduled or reported hours.",
            parts.some(v=>!v)&&parts.some(Boolean)&&"Check missing time cells."]);
        }
      } else {
        const tail=cells.filter((_,i)=>i!==who&&i!==tot).join(" ").replace(datePattern,"");
        if(/^\s*(off|closed|-+)\s*$/i.test(tail))continue;
        add(dateText,tail,typeOf(source,result.type),control,[...columnIssues,header.length>1&&"Check the date and time columns."]);
      }
    }
    if(result.rows.length===before&&page.ocr)result.rows.push({date:"",source:page.text.slice(0,500),place:page.place,
      person:"",type:result.type,issues:["Unreadable page. Compare with the original."]});
  }
  return result;
}
