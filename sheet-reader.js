/* Isolate workbook parsing from the page. Return only text cells and formatted
 * dates/times. Never interpret formulas, HTML, links or VBA. */
importScripts("./lib/sheets/xlsx.full.min.js");
self.onmessage=({data})=>{
  try {
    const book=XLSX.read(data,{type:"array",cellFormula:true,cellHTML:false,bookVBA:false,
      cellNF:true,cellText:true,sheetRows:5001});
    const result=[];
    let cells=0;
    for(const name of book.SheetNames) {
      const sheet=book.Sheets[name];
      if (!sheet?.["!ref"]) continue;
      const bounds=XLSX.utils.decode_range(sheet["!ref"]);
      cells+=(bounds.e.r+1)*(bounds.e.c+1);
      if(bounds.e.r>=5000 || cells>200000) throw Error();
      const rows=[];
      for(let r=bounds.s.r;r<=bounds.e.r;r++) {
        const row=[];
        for(let c=bounds.s.c;c<=bounds.e.c;c++) {
          const cell=sheet[XLSX.utils.encode_cell({r,c})];
          let text="";
          if(cell) {
            if(cell.f||cell.F||cell.t==="e"||cell.l) text="[check cell]";
            else if(cell.t==="n"&&XLSX.SSF.is_date(cell.z||"")) {
              const d=XLSX.SSF.parse_date_code(cell.v,{date1904:!!book.Workbook?.WBProps?.date1904});
              const pad=n=>String(n).padStart(2,"0");
              const format=cell.z.replace(/"[^"]*"/g,"");
              if(!d) text="[check cell]";
              else if(/\[h+\]/i.test(format))text=Math.floor(cell.v*24)+":"+pad(d.M);
              else if(!/[dy]/i.test(format))text=pad(d.H)+":"+pad(d.M);
              else text=d.y+"-"+pad(d.m)+"-"+pad(d.d)+(/[hs]/i.test(format)?" "+pad(d.H)+":"+pad(d.M):"");
            } else text=String(cell.w??cell.v??"").trim();
          }
          row.push(text);
        }
        if(row.some(Boolean)) rows.push(row);
      }
      if(rows.length) result.push({place:"Sheet "+name,rows});
    }
    postMessage(result);
  } catch { postMessage(null); }
};
