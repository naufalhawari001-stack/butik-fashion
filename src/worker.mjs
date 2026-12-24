import assets from './assets.mjs';
import {receiveVitals,getVitals} from './vitals.mjs';
import {validSEO,validProductSEO,validLookSEO,renderPage,routeFor,noindex,robots,sitemap,canonicalOrigin,OLD_HOST} from './seo.mjs';
const encoder=new TextEncoder();
const CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'self'; frame-src 'self'";
const baseHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':CSP,'Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Frame-Options':'SAMEORIGIN'};
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
const fail=(error,status=400)=>json({error},status);
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const eq=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const cookie=(token,max)=>'__Host-sora='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+max;
function token(req){return (req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-sora=([0-9a-f]{64})(?:;|$)/)?.[1]}
async function authorized(req,env){let t=token(req);return t?!!(await env.DB.prepare('SELECT hash FROM sessions WHERE hash=? AND expires>?').bind(await hash(t),Date.now()).first()):false}
async function readJSON(req){const text=await req.text();if(text.length>250000)throw Error('Data terlalu besar');return JSON.parse(text)}
const str=(v,max=160,allowEmpty=false)=>typeof v==='string'&&v.length<=max&&(allowEmpty||v.trim().length>0);
const num=(v,min,max,int=false)=>Number.isFinite(v)&&v>=min&&v<=max&&(!int||Number.isInteger(v));
const id=v=>str(v,64)&&/^[a-zA-Z0-9_-]+$/.test(v);
function valid(d,keys){if(!d||!d.settings||!Array.isArray(d.looks)||!Array.isArray(d.products))return false;let s=d.settings;if(!str(s.brand,60)||!str(s.season,100)||!str(s.headline,100)||!str(s.intro,400,true)||!str(s.about,5000,true)||typeof s.whatsapp!=='string'||(s.whatsapp!==''&&!/^[1-9]\d{7,14}$/.test(s.whatsapp))||!/^#[a-fA-F0-9]{6}$/.test(s.accent)||!num(s.speed,3,15)||!num(s.blur,0,4))return false;
if((s.brandTagline!==undefined&&!str(s.brandTagline,60,true))||(s.contactAddress!==undefined&&!str(s.contactAddress,500,true))||!validSEO(s,keys))return false;
if(d.looks.length<1||d.looks.length>20||d.products.length<1||d.products.length>100)return false;let pids=new Set(),lids=new Set(),image=v=>typeof v==='string'&&v.startsWith('/media/')&&keys.has(v.slice(7));
for(const p of d.products){if(!p||!id(p.id)||pids.has(p.id)||!str(p.name,120)||!str(p.category,60)||!str(p.description,1000,true)||!str(p.color,60,true)||!num(p.price,0,100000000,true)||!num(p.stock,0,1000000,true)||!Array.isArray(p.sizes)||!p.sizes.length||p.sizes.length>15||p.sizes.some(s=>!str(s,20)||s.includes('|'))||new Set(p.sizes).size!==p.sizes.length||!image(p.image)||!validProductSEO(p,keys))return false;pids.add(p.id)}
for(const l of d.looks){if(!l||!id(l.id)||lids.has(l.id)||!str(l.name,100)||!str(l.description,500,true)||!image(l.image)||!Array.isArray(l.products)||!l.products.length||l.products.length>4||new Set(l.products).size!==l.products.length||l.products.some(id=>!pids.has(id))||!validLookSEO(l))return false;lids.add(l.id)}return true}
async function getStore(env){let row=await env.DB.prepare('SELECT data, revision, updated_at FROM storefront WHERE id=1').first();return row?{data:JSON.parse(row.data),revision:row.revision,updatedAt:row.updated_at}:null}
async function login(req,env){
  if(!env.ADMIN_KEY_HASH)return fail('Kunci admin belum dikonfigurasi',503);
  let ip=await hash(req.headers.get('CF-Connecting-IP')||'unknown'),now=Date.now();
  let limit=await env.DB.prepare('SELECT count,until FROM attempts WHERE ip=?').bind(ip).first();if(limit&&limit.until>now&&limit.count>=8)return fail('Terlalu banyak percobaan. Coba dalam 15 menit.',429);
  let {key}=await readJSON(req);if(typeof key!=='string'||key.length>256||!eq(await hash(key),env.ADMIN_KEY_HASH)){
    await env.DB.prepare('INSERT INTO attempts(ip,count,until) VALUES (?,1,?) ON CONFLICT(ip) DO UPDATE SET count=CASE WHEN until<=? THEN 1 ELSE count+1 END,until=CASE WHEN until<=? THEN excluded.until ELSE until END').bind(ip,now+900000,now,now).run();return fail('Kunci admin salah',401)}
  const session=random(),duration=8*3600;await env.DB.batch([env.DB.prepare('DELETE FROM attempts WHERE ip=? OR until<?').bind(ip,now),env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now),env.DB.prepare('INSERT INTO sessions(hash,expires) VALUES(?,?)').bind(await hash(session),now+duration*1000)]);return json({ok:true},200,{'Set-Cookie':cookie(session,duration)});
}
async function upload(req,env){let length=Number(req.headers.get('Content-Length'));if(!length||length>3200000)return fail('File maksimum 3 MB',413);let form=await req.formData(),file=form.get('file');if(!(file instanceof File)||file.size<12||file.size>3000000)return fail('File tidak valid atau terlalu besar',413);
const count=await env.DB.prepare('SELECT count(*) AS n FROM media').first();if(count.n>=100)return fail('Pustaka demo maksimum 100 gambar',409);let array=new Uint8Array(await file.arrayBuffer()),mime,ext;if(array[0]===137&&array[1]===80&&array[2]===78&&array[3]===71){mime='image/png';ext='png'}else if(array[0]===255&&array[1]===216&&array[2]===255){mime='image/jpeg';ext='jpg'}else if(String.fromCharCode(...array.slice(0,4))==='RIFF'&&String.fromCharCode(...array.slice(8,12))==='WEBP'){mime='image/webp';ext='webp'}else return fail('Hanya gambar PNG, JPEG atau WebP yang diperbolehkan',415);
let key=crypto.randomUUID()+'.'+ext;await env.MEDIA.put(key,array,{httpMetadata:{contentType:mime}});try{await env.DB.prepare('INSERT INTO media(key,filename,mime,bytes) VALUES(?,?,?,?)').bind(key,file.name.slice(0,150),mime,file.size).run()}catch(e){await env.MEDIA.delete(key);throw e}return json({key,url:'/media/'+key},201)}
const matchingETag=(req,etag)=>!!etag&&String(req.headers.get('If-None-Match')||'').split(',').some(value=>value.trim()==='*'||value.trim().replace(/^W\//,'')===etag.replace(/^W\//,''));
function conditional(req,response){
  if(matchingETag(req,response.headers.get('ETag'))){const headers=new Headers(response.headers);headers.delete('Content-Length');if(response.body)response.body.cancel().catch(()=>{});return new Response(null,{status:304,headers})}
  if(req.method==='HEAD'){if(response.body)response.body.cancel().catch(()=>{});return new Response(null,{status:response.status,headers:response.headers})}
  return response;
}
async function serveMedia(req,env,ctx,url,path){
  const key=path.slice(7);
  if(!/^[a-zA-Z0-9_.-]{1,128}$/.test(key))return fail('Tidak ditemukan',404);
  // Media is already public. Cache only successful image GETs, never CMS data.
  const cache=typeof caches!=='undefined'&&ctx?.waitUntil&&!req.headers.has('Range')?caches.default:null;
  const cacheKey=new Request(url.origin+path,{method:'GET'});
  if(cache&&!/no-cache|no-store/i.test(req.headers.get('Cache-Control')||'')){
    try{const hit=await cache.match(cacheKey);if(hit){const headers=new Headers(hit.headers);headers.set('X-Atelier-Cache','HIT');return conditional(req,new Response(hit.body,{status:hit.status,headers}))}}catch(error){console.error('Media cache read',error?.message)}
  }
  const obj=req.method==='HEAD'&&typeof env.MEDIA.head==='function'?await env.MEDIA.head(key):await env.MEDIA.get(key);
  if(!obj)return fail('Gambar tidak ditemukan',404);
  const mime=obj.httpMetadata?.contentType||'image/webp';
  if(!['image/png','image/webp','image/jpeg'].includes(mime))return fail('File tidak didukung',415);
  const immutable=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:png|jpe?g|webp)$/i.test(key);
  const headers={...baseHeaders,'Content-Type':mime,'Cache-Control':immutable?'public, max-age=31536000, immutable':'public, max-age=86400','ETag':obj.httpEtag,...(Number.isFinite(obj.size)?{'Content-Length':String(obj.size)}:{}),'X-Atelier-Cache':'MISS'};
  const response=conditional(req,new Response(req.method==='HEAD'?null:obj.body,{headers}));
  if(cache&&req.method==='GET'&&response.status===200){try{ctx.waitUntil(cache.put(cacheKey,response.clone()).catch(error=>console.error('Media cache write',error?.message)))}catch(error){console.error('Media cache write',error?.message)}}
  return response;
}
export default {async fetch(req,env,ctx){try{
let url=new URL(req.url),path=url.pathname,method=req.method;
if(path.startsWith('/api/')&&['POST','PUT','PATCH','DELETE'].includes(method)&&req.headers.get('Origin')!==url.origin)return fail('Origin tidak valid',403);
if(path==='/api/vitals'&&method==='POST'){
  // A telemetry failure can never break a storefront navigation or checkout.
  try{const status=await receiveVitals(req,env,url);return new Response(null,{status,headers:{...baseHeaders,'Cache-Control':'no-store'}})}
  catch(e){console.error('CWV collection unavailable',e?.message);return new Response(null,{status:503,headers:{...baseHeaders,'Cache-Control':'no-store'}})}
}
if(path==='/api/health'&&method==='GET')return json({ok:true,service:'butik-fashion',database:!!(await env.DB.prepare('SELECT 1 AS ok').first())});
if(path==='/api/store'&&method==='GET'){let store=await getStore(env);return store?json(store):fail('Katalog belum diatur',503)}
if(path==='/api/admin/login'&&method==='POST')return login(req,env);
if(path.startsWith('/api/admin/')){
 if(!await authorized(req,env))return fail('Silakan masuk terlebih dahulu',401);
 if(path==='/api/admin/logout'&&method==='POST'){await env.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(await hash(token(req))).run();return json({ok:true},200,{'Set-Cookie':cookie('',0)})}
 if(path==='/api/admin/vitals'&&method==='GET')return json(await getVitals(env.DB,{days:Number(url.searchParams.get('days')),page:url.searchParams.get('page')||'all'}));
 if(path==='/api/admin/store'&&method==='GET')return json(await getStore(env));
 if(path==='/api/admin/store'&&method==='PUT'){let {data,revision}=await readJSON(req);let keys=(await env.DB.prepare('SELECT key FROM media').all()).results.map(r=>r.key);if(!num(revision,1,1e9,true)||!valid(data,new Set(keys)))return fail('Data belum valid: periksa nama, media, WhatsApp, harga, stok, ukuran, produk setiap look, dan pengaturan SEO/domain',422);
 let r=await env.DB.prepare('UPDATE storefront SET data=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=1 AND revision=?').bind(JSON.stringify(data),revision).run();if(!r.meta.changes)return fail('Versi berubah. Muat ulang sebelum menyimpan.',409);return json({ok:true,revision:revision+1})}
 if(path==='/api/admin/media'&&method==='GET'){let r=await env.DB.prepare('SELECT key,filename,mime,bytes FROM media ORDER BY created_at DESC,key').all();return json({media:r.results})}
 if(path==='/api/admin/media'&&method==='POST')return upload(req,env);
 return fail('Tidak ditemukan',404);
}
if(path.startsWith('/media/')&&['GET','HEAD'].includes(method))return await serveMedia(req,env,ctx,url,path);
// Render public, crawlable routes from published D1 data only. No database
// migration or extra service is required; legacy settings remain valid.
if(['GET','HEAD'].includes(method)&&(path==='/'||path==='/koleksi'||path==='/cerita'||path==='/koleksi/'||path==='/cerita/'||path.startsWith('/produk/')||path==='/robots.txt'||path==='/sitemap.xml')){
  const store=await getStore(env);
  if(!store)return new Response('Katalog belum tersedia',{status:503,headers:{...baseHeaders,'Retry-After':'60','Cache-Control':'no-store'}});
  const data=store.data,s=data.settings;
  const preview=url.searchParams.has('preview');
  const utility=path==='/robots.txt'||path==='/sitemap.xml';
  const route=utility?null:routeFor(path.replace(/^\/(koleksi|cerita)\/$/,'/$1'),data);
  if(!utility&&!route)return new Response(method==='HEAD'?null:'Halaman produk tidak ditemukan. Kembali ke katalog: /koleksi',{status:404,headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex','Cache-Control':'no-store'}});
  const origin=canonicalOrigin(url,s),canonicalPath=utility?path:route.path;
  if(!preview&&((s.seoRedirect&&s.seoDomainActive&&url.hostname===OLD_HOST&&origin!==url.origin)||canonicalPath!==path)){
    const to=new URL(canonicalPath,s.seoRedirect&&s.seoDomainActive&&url.hostname===OLD_HOST?origin:url.origin);to.search=url.search;
    return new Response(null,{status:301,headers:{...baseHeaders,Location:to.href,'Cache-Control':'no-store'}});
  }
  const headers={...baseHeaders,'Cache-Control':'no-store'};
  if(path==='/robots.txt')return new Response(method==='HEAD'?null:robots(url,s),{headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
  if(path==='/sitemap.xml'){
    if(s.seoNoindex)return new Response(null,{status:404,headers:{...headers,'X-Robots-Tag':'noindex'}});
    return new Response(method==='HEAD'?null:sitemap(url,data),{headers:{...headers,'Content-Type':'application/xml; charset=utf-8'}});
  }
  if(preview||url.searchParams.get('perf')==='1'||noindex(s,route))headers['X-Robots-Tag']='noindex, nofollow';
  return new Response(method==='HEAD'?null:renderPage(assets['/'].content,url,data,route,assets['/perf-probe.js']?.version,assets['/vitals.js']?.version),{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}
if(['/admin/performance','/admin/vitals'].includes(path)&&!await authorized(req,env))return new Response(null,{status:302,headers:{...baseHeaders,Location:'/admin','Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
// This isolated public lab only displays the public storefront in test mode.
// The CMS and its APIs remain authenticated; this page is never indexed.
let item=assets[path==='/tes-performa'?'/admin/performance':path];if(item&&['GET','HEAD'].includes(method)){
  const versioned=item.version&&url.searchParams.get('v')===item.version;
  const headers={...baseHeaders,'Content-Type':item.type,'Cache-Control':item.type.includes('html')?'no-store':versioned?'public, max-age=31536000, immutable':item.base64?'public, max-age=86400':'public, max-age=300, must-revalidate',...(item.version?{ETag:'"'+item.version+'"'}:{})};
  if(['/admin','/admin/performance','/admin/vitals','/tes-performa'].includes(path))headers['X-Robots-Tag']='noindex, nofollow';
  const body=method==='HEAD'?null:item.base64?Uint8Array.from(atob(item.base64),c=>c.charCodeAt(0)):item.content;
  const response=new Response(body,{headers});
  return item.type.includes('html')?response:conditional(req,response);
}
return fail('Halaman tidak ditemukan',404);
}catch(e){console.error('Request failed',e?.message);return fail('Permintaan gagal. Coba lagi.',500)}}};
