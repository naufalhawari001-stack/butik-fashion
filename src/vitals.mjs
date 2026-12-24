// Anonymous first-party RUM. Fixed metric buckets and a 35-day rolling ring
// keep both write volume and storage bounded; the page-specific IDs, URLs,
// interaction targets, IPs, cookies and individual event records are absent.
export const MAX_DAILY=1000, RETENTION=35, MIN_SAMPLES=20;
const DEVICES=['desktop','mobile'], PAGES=['home','catalog','product','about'];
const NAMES=['lcp','inp','cls'];
const LIMITS={lcp:[2500,4000],inp:[200,500],cls:[100,250]};
const MAX={lcp:60000,inp:60000,cls:10000};
export const dayNumber=(now=Date.now())=>Math.floor((now+7*3600000)/86400000);
const isoDay=day=>new Date(day*86400000).toISOString().slice(0,10);
function bucket(name,value){
  if(value===null||value===undefined)return null;
  let v=name==='cls'?value*1000:value, step;
  if(name==='lcp')step=v<=4000?50:v<=10000?250:1000;
  else if(name==='inp')step=v<=200?8:v<=500?20:v<=2000?50:v<=10000?250:1000;
  else step=v<=250?5:v<=1000?25:100;
  if(v>MAX[name])return MAX[name]+1;
  // Round conservatively upwards, leaving the official Good/Poor boundaries
  // exactly on bucket edges. CSS layout shift remains in thousandths.
  return Math.max(0,Math.ceil((v-1e-9)/step)*step);
}
export function validateReport(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||body.v!==1||!DEVICES.includes(body.device)||!PAGES.includes(body.page)||Object.keys(body).some(k=>!['v','device','page',...NAMES].includes(k)))return null;
  const out={device:body.device,page:body.page};
  for(const name of NAMES){
    const value=body[name];
    if(value===null||value===undefined){out[name]=null;continue}
    if(typeof value!=='number'||!Number.isFinite(value)||value<0)return null;
    out[name]=bucket(name,value);
  }
  if(NAMES.every(k=>out[k]===null))return null;
  return out;
}
const storeSQL=`INSERT INTO cwv_daily(slot,day,device,page,visits,lcp,inp,cls)
SELECT ?,?,?,?,1,?,?,?
WHERE (SELECT COALESCE(SUM(visits),0) FROM cwv_daily WHERE slot=? AND day=?) < ?
ON CONFLICT(slot,device,page) DO UPDATE SET
  day=excluded.day,
  visits=CASE WHEN cwv_daily.day=excluded.day THEN cwv_daily.visits+1 ELSE 1 END,
  lcp=CASE WHEN cwv_daily.day<>excluded.day THEN excluded.lcp WHEN excluded.lcp='{}' THEN cwv_daily.lcp ELSE json_set(cwv_daily.lcp,?,COALESCE(json_extract(cwv_daily.lcp,?),0)+1) END,
  inp=CASE WHEN cwv_daily.day<>excluded.day THEN excluded.inp WHEN excluded.inp='{}' THEN cwv_daily.inp ELSE json_set(cwv_daily.inp,?,COALESCE(json_extract(cwv_daily.inp,?),0)+1) END,
  cls=CASE WHEN cwv_daily.day<>excluded.day THEN excluded.cls WHEN excluded.cls='{}' THEN cwv_daily.cls ELSE json_set(cwv_daily.cls,?,COALESCE(json_extract(cwv_daily.cls,?),0)+1) END`;
export async function addReport(db,report,day=dayNumber()){
  const slot=((day%RETENTION)+RETENTION)%RETENTION;
  const data=NAMES.map(k=>report[k]===null?'{}':JSON.stringify({[report[k]]:1}));
  const paths=NAMES.flatMap(k=>{const p='$."'+(report[k]??0)+'"';return [p,p]});
  const result=await db.prepare(storeSQL).bind(slot,day,report.device,report.page,...data,slot,day,MAX_DAILY,...paths).run();
  return Number(result.meta?.changes)>0;
}
function pageGroup(path){if(path==='/')return 'home';if(path==='/koleksi')return 'catalog';if(path==='/cerita')return 'about';if(path.startsWith('/produk/'))return 'product';return null}
function privacyExcluded(req,origin,report){
  const ua=req.headers.get('User-Agent')||'';
  if(!ua||/bot|crawler|spider|headless|lighthouse|pagespeed|preview|curl|wget/i.test(ua)||req.headers.get('DNT')==='1'||req.headers.get('Sec-GPC')==='1'||req.cf?.botManagement?.verifiedBot===true)return true;
  const site=req.headers.get('Sec-Fetch-Site');if(site&&site!=='same-origin')return true;
  const referer=req.headers.get('Referer');
  if(referer){try{const u=new URL(referer);if(u.origin!==origin||u.searchParams.has('preview')||u.searchParams.has('perf')||pageGroup(u.pathname)!==report.page)return true}catch{return true}}
  return false;
}
async function readSmall(req){
  const size=Number(req.headers.get('Content-Length')||0);if(size>512)return {status:413};
  if(!req.body)return {status:400};
  const reader=req.body.getReader(),data=new Uint8Array(512);let n=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(n+value.length>data.length){await reader.cancel();return {status:413}}data.set(value,n);n+=value.length}
    return {body:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,n)))};
  }catch{return {status:400}}
  finally{reader.releaseLock()}
}
let cappedDay=-1;
// The endpoint is best-effort. Once the daily cap is reached, this isolate
// avoids even the D1 read for subsequent beacons until tomorrow.
export async function receiveVitals(req,env,url){
  if(!/^(application\/json|text\/plain)(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))return 415;
  if(req.headers.get('Origin')!==url.origin)return 403;
  const payload=await readSmall(req);if(payload.status)return payload.status;
  const report=validateReport(payload.body);if(!report)return 400;
  if(privacyExcluded(req,url.origin,report))return 204;
  const day=dayNumber();if(cappedDay===day)return 204;
  if(!await addReport(env.DB,report,day))cappedDay=day;
  return 204;
}
function accum(){return {visits:0,lcp:new Map(),inp:new Map(),cls:new Map()}}
function merge(target,row){
  target.visits+=Number(row.visits)||0;
  for(const name of NAMES){
    let bins={};try{bins=JSON.parse(row[name])}catch{}
    for(const [key,count] of Object.entries(bins)){const k=Number(key);if(Number.isInteger(k)&&k>=0&&k<=MAX[name]+1&&Number.isInteger(count)&&count>0)target[name].set(k,(target[name].get(k)||0)+count)}
  }
}
function metric(map,name){
  const bins=[...map.entries()].sort((a,b)=>a[0]-b[0]),count=bins.reduce((a,[,n])=>a+n,0),threshold=Math.ceil(count*.75);
  let cumulative=0,p75=null,good=0;
  for(const [v,n] of bins){cumulative+=n;if(v<=LIMITS[name][0])good+=n;if(p75===null&&cumulative>=threshold)p75=v}
  const status=count<MIN_SAMPLES?'insufficient':p75<=LIMITS[name][0]?'good':p75<=LIMITS[name][1]?'improve':'poor';
  return {count,p75:p75===null?null:name==='cls'?p75/1000:p75,overflow:p75!==null&&p75>MAX[name],good,status};
}
function summarize(a){return {visits:a.visits,metrics:Object.fromEntries(NAMES.map(k=>[k,metric(a[k],k)]))}}
export async function getVitals(db,{days=28,page='all',today=dayNumber()}={}){
  days=days===7?7:28;if(page!=='all'&&!PAGES.includes(page))page='all';
  const start=today-days+1;
  const {results}=await db.prepare('SELECT day,device,page,visits,lcp,inp,cls FROM cwv_daily WHERE day BETWEEN ? AND ?').bind(start,today).all();
  const totalByDay=new Map(),groups=Object.fromEntries(DEVICES.map(d=>[d,{all:accum(),daily:new Map()}]));
  for(const row of results){
    totalByDay.set(row.day,(totalByDay.get(row.day)||0)+row.visits);
    if(page!=='all'&&row.page!==page)continue;
    const g=groups[row.device];if(!g)continue;merge(g.all,row);
    if(!g.daily.has(row.day))g.daily.set(row.day,accum());merge(g.daily.get(row.day),row);
  }
  return {days,page,from:isoDay(start),to:isoDay(today),timezone:'Asia/Jakarta',cap:MAX_DAILY,todaySamples:totalByDay.get(today)||0,cappedDays:[...totalByDay.values()].filter(n=>n>=MAX_DAILY).length,minSamples:MIN_SAMPLES,
    devices:DEVICES.map(device=>({device,...summarize(groups[device].all),daily:Array.from({length:days},(_,i)=>{const day=today-i;return {date:isoDay(day),...summarize(groups[device].daily.get(day)||accum())}})}))};
}
