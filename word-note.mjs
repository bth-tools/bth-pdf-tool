// Read only the main WordprocessingML part. Never unpack paths, follow
// relationships, run fields or load embedded objects. Bound actual output too.
const MAX = 4 * 1024 * 1024;
function check(condition) {
  if (!condition) throw Error("Unsupported or damaged Word document.");
}

async function documentPart(file, signal) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const u16 = i => view.getUint16(i,true), u32 = i => view.getUint32(i,true);
  let end = bytes.length - 22;
  const limit = Math.max(0,end - 65535);
  while (end >= limit && u32(end) !== 0x06054b50) end--;
  check(end >= limit && !u32(end+4) && u16(end+10) <= 2000);
  const name = i => new TextDecoder().decode(bytes.subarray(i,i+17));
  let pos = u32(end+16), part, images = false;
  for (let i = 0; i < u16(end+10); i++) {
    check(pos < end && u32(pos) === 0x02014b50);
    const len = u16(pos+28);
    const path = name(pos+46);
    images ||= path.startsWith("word/media/");
    if (len === 17 && path === "word/document.xml") {
      const start = u32(pos+42), method = u16(pos+10);
      const size = u32(pos+24), compressed = u32(pos+20);
      check(!part && !(u16(pos+8)&1) && [0,8].includes(method) && size <= MAX);
      check(u32(start) === 0x04034b50 && u16(start+26) === len && name(start+30) === path);
      const offset = start+30+len+u16(start+28);
      check(offset+compressed <= end);
      part = {offset,compressed,size,method};
    }
    pos += 46+len+u16(pos+30)+u16(pos+32);
  }
  check(part);
  const {offset,compressed,size,method} = part;
  let stream = file.slice(offset,offset+compressed).stream();
  if (method) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
  const output = new Uint8Array(size), reader = stream.getReader();
  let cursor = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const {done,value} = await reader.read();
      if (done) break;
      check(cursor+value.length <= size);
      output.set(value,cursor);
      cursor += value.length;
    }
  } finally { await reader.cancel(); }
  check(cursor === size);
  return {xml:new TextDecoder("utf-8",{fatal:true}).decode(output),images};
}

export async function wordNote(file,signal) {
  const {xml,images} = await documentPart(file,signal);
  check(!/<!DOCTYPE|<!ENTITY/i.test(xml));
  const doc = new DOMParser().parseFromString(xml,"application/xml");
  const body = doc.getElementsByTagNameNS("*","body")[0];
  check(body && !doc.querySelector("parsererror") && doc.getElementsByTagName("*").length < 80000);
  const lines = [];
  let heading = "", header = [], paragraph = 0, row = 0;
  const nodes = (node,tag) => Array.from(node.getElementsByTagNameNS("*",tag));
  function text(p) {
    return nodes(p,"*").map(n => n.localName === "t" ? n.textContent :
      ["tab","br","cr"].includes(n.localName) ? " " : "").join("").trim();
  }
  function add(place,value,columns) {
    if (value) lines.push({place,text:value,heading,columns});
    check(lines.length <= 1000);
  }
  for (const child of body.children) {
    if (child.localName === "p") {
      const value = text(child);
      const style = nodes(child,"pStyle")[0]?.attributes;
      if (style && /heading/i.test(Array.from(style).map(a=>a.value).join(" "))) heading = value;
      add("Paragraph "+(++paragraph),value);
    } else if (child.localName === "tbl") {
      header = [];
      for (const tr of nodes(child,"tr")) {
        const cells = Array.from(tr.children).filter(c=>c.localName==="tc")
          .map(c=>nodes(c,"p").map(text).filter(Boolean).join("; "));
        if (!header.length && !/\d/.test(cells.join(""))) header = cells;
        add("Table row "+(++row),cells.join("\t"),header);
      }
    } else if (child.localName !== "sectPr") {
      for (const p of nodes(child,"p")) add("Paragraph "+(++paragraph),text(p));
    }
  }
  if (images || nodes(body,"drawing").length || nodes(body,"pict").length)
    lines.push({place:"Word images",text:"",warning:"Embedded images were not read. Upload them separately or enter their details here."});
  return lines;
}
