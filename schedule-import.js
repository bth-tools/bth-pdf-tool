/* STAR print-view import. Pure parsing; ambiguous facts are kept for review. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.BTHImport=factory();})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  function dates(text){const out=[];const re=/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|0CT|NOV|DEC)\s+(\d{1,2})\s+(20\d{2})\b/g;let m;while((m=re.exec(text))){const month=months.indexOf(m[1].replace('0CT','OCT'))+1;out.push(m[3]+'-'+String(month).padStart(2,'0')+'-'+m[2].padStart(2,'0'));}return out;}
  function clock(s){if(!/^\d{3,4}$/.test(s))return null;const n=s.padStart(4,'0'),h=Number(n.slice(0,2)),m=Number(n.slice(2));return h<24&&m<60?h*60+m:null;}
  function parse(pages){
    const text=pages.map(p=>p.text).join('\n').replace(/\u00a0/g,' ').replace(/\bM\s+aui\b/g,'Maui').replace(/\bM\s+anoa\b/g,'Manoa');
    const starts=[...text.matchAll(/\b([A-Z]{2,5})\s+(\d{3}[A-Z]{0,2})\s*:\s*([^\n]*)/g)];
    const courses=[];
    for(let i=0;i<starts.length;i++){
      const m=starts[i],chunk=text.slice(m.index,i+1<starts.length?starts[i+1].index:text.length);
      const code=m[1]+' '+m[2];
      const credit=/Credits\s*:\s*(\d+(?:\.\d+)?)/i.exec(chunk);
      // OCR can add a quote before CRN or omit the slash in When/Where.
      // Keep recovery within the labeled course block, not its calendar grid.
      const campus=/Campus[ \t]*:[ \t]*([^\n]*?)(?=[ \t]*['‘’`]*[ \t]*(?:CRN|Credits|When\s*\/?\s*Where|Start date|End date)\s*:|\n|$)/i.exec(chunk);
      const when=/When\s*\/?\s*Where\s*:\s*([\s\S]*?)(?=Credits\s*:|CRN\s*:|Start\s+date\s*:|End\s+date\s*:|$)/i.exec(chunk);
      // PDF text can put both labels on one line. Stop at the next label so
      // an end date cannot become a second component's start date.
      const startLabel=/Start\s+date\s*:\s*([^\n]*?)(?=(?:Start|End)\s+date\s*:|\n|$)/i.exec(chunk),endLabel=/End\s+date\s*:\s*([^\n]*?)(?=(?:Start|End)\s+date\s*:|\n|$)/i.exec(chunk);
      const from=dates(startLabel?startLabel[1]:''),until=dates(endLabel?endLabel[1]:'');
      const times=when?when[1]:'';const components=[...times.matchAll(/(?:\b([MTWRFSU](?:\s*[MTWRFSU])*)\s*)?\(\s*(\d{3,4}|TBA)\s+to\s+(\d{3,4}|TBA)\s*\)/gi)];
      const meetings=[],notes=[];
      components.forEach((c,j)=>{const start=clock(c[2]),end=clock(c[3]);if(start==null||end==null||end<=start||!c[1])return;
        // A range beside a meeting overrides the parallel/shared course dates.
        // Bound the search by the next component so its range cannot leak back.
        const detail=times.slice(c.index+c[0].length,j+1<components.length?components[j+1].index:times.length);
        const range=/\[([^\]]*)\]/g;let match,componentDates=[];
        while((match=range.exec(detail))){const pair=dates(match[1]);if(pair.length===2){componentDates=pair;break;}}
        // Keep the resolved dates for the parser's consumers. In the editor a
        // shared range belongs to the course alone, so corrections propagate.
        const shared=!componentDates.length && new Set(from).size<=1 && new Set(until).size<=1;
        for(const day of c[1].toUpperCase().replace(/\s/g,'')){
          const meeting={day:{U:0,M:1,T:2,W:3,R:4,F:5,S:6}[day],startMin:start,endMin:end,
            startDate:componentDates[0]||from[j]||from[0]||'',endDate:componentDates[1]||until[j]||until[0]||''};
          if(shared)meeting.usesCourseDates=true;
          meetings.push(meeting);
        }
      });
      const hasTBA=/\bTBA\b/i.test(times);
      // No meetings means async, just as in manual entry. Damaged time-like
      // text warrants review, but does not change that default or block use.
      const remainder=components.reduce((s,c)=>s.replace(c[0],''),times);
      const needsMeetingReview=/\([^)]*\d{3,}[^)]*\)/.test(remainder) || components.some(c=>
        !/TBA/i.test(c[0])&&(!c[1]||clock(c[2])==null||clock(c[3])==null||clock(c[3])<=clock(c[2])));
      const mode=meetings.length?'scheduled':'async';
      if(needsMeetingReview)notes.push('Some meeting text could not be read reliably. Compare the extracted source text with your schedule and enter any missing meetings.');
      if(meetings.length&&hasTBA)notes.push('Also lists a TBA component. No extra attendance hours have been assumed.');
      if(!from.length||!until.length)notes.push('Course dates were not fully read. Check them against the schedule.');
      if(!credit||![1,2,3,4].includes(Number(credit[1])))notes.push('Check credits: this tool supports 1–4 credits.');
      const allFrom=from.slice().sort(),allUntil=until.slice().sort();
      courses.push({code,credits:credit?Number(credit[1]):null,campus:campus?campus[1].trim():'',mode,meetings,needsMeetingReview,startDate:allFrom[0]||'',endDate:allUntil[allUntil.length-1]||'',notes,source:chunk.trim()});
    }
    const head=text.slice(0,starts[0]?starts[0].index:0);
    // Handwritten totals on redacted scans can resemble the name/program separator.
    // Only accept a name-shaped prefix; leave ambiguous OCR text for manual entry.
    const candidates=[...head.matchAll(/^([^\n|]{3,80})\s*\|/gm)].map(m=>m[1].trim());
    const names=[...new Set(candidates.filter(candidate=>/^[\p{L}\p{M}][\p{L}\p{M} .'’ʻ-]+$/u.test(candidate)&&candidate.split(/\s+/).length>=2&&
      !/^(?:generated|printed|schedule|my pathway|registration|semester|term|page|star|synthetic)\b/i.test(candidate)))];
    const name=names.length===1?names[0]:'';
    // Keep source order without designating a home campus. Use a comparison
    // key only for matching; keep the first spelling in the editable field.
    const campuses=new Map();
    for(const c of courses){
      const label=c.campus.replace(/\s+/g,' ').trim();
      if(!label || /^(?:TBA|N\/A|unknown)$/i.test(label))continue;
      const key=label.normalize('NFD').replace(/\u0304/g,'').replace(/['‘’ʻ]/g,'')
        .toLowerCase().replace(/^(?:uh|university of hawaii(?: at)?)\s+/,'');
      const short=/^(?:manoa|hilo|west oahu|maui college)$/.test(key);
      if(!campuses.has(key))campuses.set(key,short&&!/^(?:UH|University)\s/i.test(label)?'UH '+label:label);
    }
    const institutions=Array.from(campuses.values());
    return {name,institution:institutions.join('; '),institutions,courses,ocr:pages.some(p=>p.ocr),pages:pages.length};
  }
  return {parse};
});
