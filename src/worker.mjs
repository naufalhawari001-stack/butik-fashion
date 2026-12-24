import assets from './assets.mjs';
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
// Optional SEO settings preserve all existing storefront records.
for(const [key,max] of [['seoTitle',100],['seoDescription',200],['ogImageAlt',160]]){
  if(s[key]!==undefined&&!str(s[key],max,true))return false;
}
if(s.ogImage!==undefined&&s.ogImage!==''&&!(typeof s.ogImage==='string'&&/^\/media\/[a-zA-Z0-9_.-]+\.(?:jpg|jpeg|png)$/i.test(s.ogImage)&&keys.has(s.ogImage.slice(7))))return false;
if(d.looks.length<1||d.looks.length>20||d.products.length<1||d.products.length>100)return false;let pids=new Set(),lids=new Set(),image=v=>typeof v==='string'&&v.startsWith('/media/')&&keys.has(v.slice(7));
for(const p of d.products){if(!p||!id(p.id)||pids.has(p.id)||!str(p.name,120)||!str(p.category,60)||!str(p.description,1000,true)||!str(p.color,60,true)||!num(p.price,0,100000000,true)||!num(p.stock,0,1000000,true)||!Array.isArray(p.sizes)||!p.sizes.length||p.sizes.length>15||p.sizes.some(s=>!str(s,20)||s.includes('|'))||new Set(p.sizes).size!==p.sizes.length||!image(p.image))return false;pids.add(p.id)}
for(const l of d.looks){if(!l||!id(l.id)||lids.has(l.id)||!str(l.name,100)||!str(l.description,500,true)||!image(l.image)||!Array.isArray(l.products)||!l.products.length||l.products.length>4||new Set(l.products).size!==l.products.length||l.products.some(id=>!pids.has(id)))return false;lids.add(l.id)}return true}
async function getStore(env){let row=await env.DB.prepare('SELECT data, revision, updated_at FROM storefront WHERE id=1').first();return row?{data:JSON.parse(row.data),revision:row.revision,updatedAt:row.updated_at}:null}
const COVER='/og-cover-v1.jpg';
const htmlEscape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function cleanText(value,max){
  const text=String(value??'').replace(/\s+/g,' ').trim();
  if(Array.from(text).length<=max)return text;
  const cut=Array.from(text).slice(0,max-1).join('');
  const space=cut.lastIndexOf(' ');
  return (space>max*.65?cut.slice(0,space):cut).trimEnd()+'…';
}
function socialHead(url,settings={}){
  const brand=cleanText(settings.brand,60)||'Atelier Sora';
  const title=cleanText(settings.seoTitle,100)||cleanText(brand+' — Butik Fashion & Runway Interaktif',100);
  const description=cleanText(settings.seoDescription,200)||cleanText(settings.intro,160)||'Jelajahi koleksi busana modern dan temukan inspirasi gaya melalui runway interaktif.';
  // Use same-origin, published JPEG/PNG media only; never trust external URLs.
  const customImage=typeof settings.ogImage==='string'&&/^\/media\/[a-zA-Z0-9_.-]+\.(?:jpg|jpeg|png)$/i.test(settings.ogImage);
  const imageUrl=new URL(customImage?settings.ogImage:COVER,url.origin).href;
  const imageType=customImage&&/\.png$/i.test(settings.ogImage)?'image/png':'image/jpeg';
  const alt=cleanText(settings.ogImageAlt,160)||(customImage?'Foto koleksi '+brand:'Empat tampilan koleksi busana ivory, olive, batik dan plum dari '+brand);
  const canonical=new URL('/',url.origin).href;
  const meta=(name,value,attr='property')=>'<meta '+attr+'="'+name+'" content="'+htmlEscape(value)+'">';
  return [
    '<title>'+htmlEscape(title)+'</title>',
    meta('description',description,'name'),
    '<link rel="canonical" href="'+htmlEscape(canonical)+'">',
    meta('og:title',title),meta('og:description',description),meta('og:type','website'),meta('og:url',canonical),meta('og:site_name',brand),meta('og:locale','id_ID'),
    meta('og:image',imageUrl),meta('og:image:secure_url',imageUrl),meta('og:image:type',imageType),
    ...(!customImage?[meta('og:image:width','1200'),meta('og:image:height','630')]:[]),meta('og:image:alt',alt),
    meta('twitter:card','summary_large_image','name'),meta('twitter:title',title,'name'),meta('twitter:description',description,'name'),meta('twitter:image',imageUrl,'name'),meta('twitter:image:alt',alt,'name'),
    ...(url.searchParams.has('preview')?[meta('robots','noindex, nofollow','name')]:[])
  ].join('\n');
}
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
export default {async fetch(req,env){try{
let url=new URL(req.url),path=url.pathname,method=req.method;
if(path.startsWith('/api/')&&['POST','PUT','PATCH','DELETE'].includes(method)&&req.headers.get('Origin')!==url.origin)return fail('Origin tidak valid',403);
if(path==='/api/health'&&method==='GET')return json({ok:true,service:'butik-fashion',database:!!(await env.DB.prepare('SELECT 1 AS ok').first())});
if(path==='/api/store'&&method==='GET'){let store=await getStore(env);return store?json(store):fail('Katalog belum diatur',503)}
if(path==='/api/admin/login'&&method==='POST')return login(req,env);
if(path.startsWith('/api/admin/')){
 if(!await authorized(req,env))return fail('Silakan masuk terlebih dahulu',401);
 if(path==='/api/admin/logout'&&method==='POST'){await env.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(await hash(token(req))).run();return json({ok:true},200,{'Set-Cookie':cookie('',0)})}
 if(path==='/api/admin/store'&&method==='GET')return json(await getStore(env));
 if(path==='/api/admin/store'&&method==='PUT'){let {data,revision}=await readJSON(req);let keys=(await env.DB.prepare('SELECT key FROM media').all()).results.map(r=>r.key);if(!num(revision,1,1e9,true)||!valid(data,new Set(keys)))return fail('Data belum valid: periksa nama, media, WhatsApp, harga, stok, ukuran, dan produk di setiap look',422);
 let r=await env.DB.prepare('UPDATE storefront SET data=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=1 AND revision=?').bind(JSON.stringify(data),revision).run();if(!r.meta.changes)return fail('Versi berubah. Muat ulang sebelum menyimpan.',409);return json({ok:true,revision:revision+1})}
 if(path==='/api/admin/media'&&method==='GET'){let r=await env.DB.prepare('SELECT key,filename,mime,bytes FROM media ORDER BY created_at DESC,key').all();return json({media:r.results})}
 if(path==='/api/admin/media'&&method==='POST')return upload(req,env);
 return fail('Tidak ditemukan',404);
}
if(path.startsWith('/media/')&&['GET','HEAD'].includes(method)){let key=path.slice(7);if(!/^[a-zA-Z0-9_.-]{1,128}$/.test(key))return fail('Tidak ditemukan',404);let obj=await env.MEDIA.get(key);if(!obj)return fail('Gambar tidak ditemukan',404);let mime=obj.httpMetadata?.contentType||'image/webp';if(!['image/png','image/webp','image/jpeg'].includes(mime))return fail('File tidak didukung',415);return new Response(method==='HEAD'?null:obj.body,{headers:{...baseHeaders,'Content-Type':mime,'Cache-Control':'public, max-age=86400','ETag':obj.httpEtag}})}
let item=assets[path];if(item&&['GET','HEAD'].includes(method)){
  const headers={...baseHeaders,'Content-Type':item.type,'Cache-Control':item.type.includes('html')?'no-store':item.base64?'public, max-age=86400':'public, max-age=300'};
  if(path==='/admin'||(path==='/'&&url.searchParams.has('preview')))headers['X-Robots-Tag']='noindex, nofollow';
  if(item.base64)return new Response(method==='HEAD'?null:Uint8Array.from(atob(item.base64),c=>c.charCodeAt(0)),{headers});
  let content=item.content;
  if(path==='/'){
    let settings={};
    try{settings=(await getStore(env))?.data?.settings||{}}catch(error){console.error('SEO metadata fallback',error?.message)}
    content=content.replace(/<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,()=>socialHead(url,settings));
  }
  return new Response(method==='HEAD'?null:content,{headers});
}
return fail('Halaman tidak ditemukan',404);
}catch(e){console.error('Request failed',e?.message);return fail('Permintaan gagal. Coba lagi.',500)}}};
