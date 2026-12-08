"use strict";
const express=require("express"),fs=require("fs"),path=require("path"),os=require("os");
const {makeRow,calc}=require("./oee");
const DIR=process.env.DATA_DIR||(process.env.VERCEL?path.join(os.tmpdir(),"linelens-data"):path.join(__dirname,"data")),MAX=5000,MAX_WS=2000,PORT=process.env.PORT||3000;
const CSP="default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
fs.mkdirSync(DIR,{recursive:true});

/* storage: one JSON file per workspace. Workspace ids are validated hex, so paths cannot escape DIR. */
const file=w=>path.join(DIR,w+".json");
const load=w=>{try{const x=JSON.parse(fs.readFileSync(file(w),"utf8"));return Array.isArray(x.rows)?x.rows:[]}catch(e){return[]}};
const store=(w,rows)=>{const f=file(w),t=f+"."+process.pid+".tmp";fs.writeFileSync(t,JSON.stringify({rows}));fs.renameSync(t,f)};

/* validate and save shifts; the same makeRow() runs in the browser */
function add(w,inp){const rows=load(w),have=new Set(rows.map(r=>r.id)),added=[],errors=[];
 if(!rows.length&&!fs.existsSync(file(w))&&fs.readdirSync(DIR).length>=MAX_WS)throw Object.assign(new Error("Server is full, try again later"),{status:503});
 inp.forEach((o,i)=>{if(rows.length>=MAX)return errors.length<5&&errors.push("Row limit of 5000 reached");
  o=o&&typeof o==="object"?o:{};
  const m=makeRow({...o,stops:Array.isArray(o.stops)?o.stops.map(s=>`${s&&s.r}:${s&&s.m}`).join("; "):o.stops});
  if(m.e)return errors.length<5&&errors.push(`Row ${i+1}: ${m.e}`);
  if(typeof o.id==="string"&&/^[a-z0-9]{6,20}$/.test(o.id)&&!have.has(o.id))m.r.id=o.id;
  rows.push(m.r);have.add(m.r.id);added.push(m.r)});
 if(added.length){rows.sort((a,b)=>a.date.localeCompare(b.date));store(w,rows)}
 return{added,errors}}

/* simple per-IP rate limit: 300 requests a minute */
const hits=new Map();
const limit=(req,res,next)=>{const now=Date.now(),h=hits.get(req.ip);
 if(!h||now-h.t>6e4){if(hits.size>1e4)hits.clear();hits.set(req.ip,{t:now,n:1});return next()}
 if(++h.n>300)return res.status(429).json({error:"Too many requests, slow down"});next()};

const ws=(req,res,next)=>{const w=req.get("x-workspace")||"";
 if(!/^[a-f0-9]{32}$/.test(w))return res.status(400).json({error:"Missing or invalid X-Workspace header"});req.ws=w;next()};

const app=express();
app.disable("x-powered-by");app.set("trust proxy",1);
app.use((req,res,next)=>{res.set({"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":CSP});next()});
app.use("/api",limit,express.json({limit:"4mb"}));

app.get("/api/health",(q,s)=>s.json({ok:true}));
app.get("/api/shifts",ws,(req,res)=>res.json({rows:load(req.ws)}));
app.post("/api/shifts",ws,(req,res)=>{const {added,errors}=add(req.ws,[req.body]);
 if(!added.length)return res.status(400).json({error:String(errors[0]||"Invalid shift").replace(/^Row 1: /,"")});
 res.status(201).json({row:added[0]})});
app.post("/api/shifts/bulk",ws,(req,res)=>{const inp=req.body&&req.body.rows;
 if(!Array.isArray(inp)||inp.length>MAX)return res.status(400).json({error:"rows must be an array of up to 5000 shifts"});
 const {added,errors}=add(req.ws,inp);res.status(201).json({added:added.length,rejected:inp.length-added.length,errors})});
app.delete("/api/shifts/:id",ws,(req,res)=>{const rows=load(req.ws),left=rows.filter(r=>r.id!==req.params.id);
 if(left.length===rows.length)return res.status(404).json({error:"Shift not found"});store(req.ws,left);res.sendStatus(204)});
app.delete("/api/shifts",ws,(req,res)=>{store(req.ws,[]);res.sendStatus(204)});
app.get("/api/summary",ws,(req,res)=>{let rows=load(req.ws);const m=req.query.machine;if(typeof m==="string"&&m)rows=rows.filter(r=>r.machine===m);
 const c=calc(rows);if(!c)return res.json({shifts:0});
 const stops={};rows.forEach(r=>r.stops.forEach(s=>stops[s.r]=(stops[s.r]||0)+s.m));const rd=v=>Math.round(v*1e4)/1e4;
 res.json({shifts:rows.length,oee:rd(c.oee),availability:rd(c.A),performance:rd(c.P),quality:rd(c.Q),
  minutes:{planned:Math.round(c.p),stops:Math.round(c.d),slowRunning:Math.round(c.sl),rejects:Math.round(c.ql),productive:Math.round(c.gm)},
  topStops:Object.entries(stops).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([reason,minutes])=>({reason,minutes}))})});
app.use("/api",(q,s)=>s.status(404).json({error:"Not found"}));

app.use(express.static(path.join(__dirname,"..","public")));
app.use((err,req,res,next)=>{const s=err.status||500;if(s>=500)console.error(err);res.status(s).json({error:s<500||err.expose?err.message:"Server error"})});

if(require.main===module)app.listen(PORT,()=>console.log(`LineLens running on http://localhost:${PORT}`));
module.exports=app;
