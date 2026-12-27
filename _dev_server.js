// Serve only the application, its blank forms and local libraries on loopback.
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
module.exports=()=>new Promise(resolve=>{
  const server=http.createServer((req,res)=>{
    let file;
    try { file=decodeURIComponent(req.url.split("?")[0].slice(1))||"index.html"; }
    catch { res.writeHead(400).end();return; }
    const type={".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".html":"text/html",".pdf":"application/pdf",".webmanifest":"application/manifest+json"}[path.extname(file)];
    const allowed=/^(?:(?:icons|lib)\/[\w./-]+|index\.html|docs\/quick-start\.html|[a-z-]+\.(?:js|mjs|css|webmanifest)|ClassAttend_DHS 816\.pdf|MonitoredStudy_DHS 817\.pdf|StudyTimesheet_DHS 819\.pdf)$/;
    if(file.includes("..")||!allowed.test(file)){
      res.writeHead(404).end();return;
    }
    fs.readFile(path.join(__dirname,file),(err,data)=>{
      res.writeHead(err?404:200,{"Content-Type":type||"application/octet-stream"});
      res.end(data);
    });
  });
  server.listen(0,"127.0.0.1",()=>resolve({url:"http://127.0.0.1:"+server.address().port,server}));
});

if(require.main===module)module.exports().then(({url})=>console.log("Local review only · "+url));
