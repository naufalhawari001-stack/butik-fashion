import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync,readdirSync} from 'node:fs';import {createHash} from 'node:crypto';import worker from '../src/worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync('schema.sql','utf8'));db.prepare('INSERT INTO storefront(id,data) VALUES(1,?)').run(readFileSync('seed.json','utf8'));let media=new Map();for(const k of readdirSync('media')){let b=readFileSync('media/'+k);media.set(k,b);db.prepare('INSERT INTO media(key,filename,mime,bytes) VALUES(?,?,?,?)').run(k,k,'image/webp',b.length)}
function prepare(sql,params=[]){return {bind:(...args)=>prepare(sql,args),first:async()=>db.prepare(sql).get(...params),all:async()=>({results:db.prepare(sql).all(...params)}),run:async()=>({meta:db.prepare(sql).run(...params)})}}
const env={DB:{prepare,batch:async stmts=>Promise.all(stmts.map(s=>s.run()))},MEDIA:{get:async k=>media.has(k)?{body:media.get(k),httpMetadata:{contentType:k.endsWith('.jpg')?'image/jpeg':k.endsWith('.png')?'image/png':'image/webp'},httpEtag:'"test"'}:null,put:async(k,b)=>media.set(k,b),delete:async k=>media.delete(k)},ADMIN_KEY_HASH:createHash('sha256').update('test-only-not-production').digest('hex')};
const base='https://unit.example',call=(path,method='GET',body,cookie,origin=base)=>worker.fetch(new Request(base+path,{method,headers:{'Content-Type':'application/json','Origin':origin,...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);
let r=await call('/api/health');assert.equal(r.status,200);assert.equal((await r.json()).database,true);
r=await call('/?utm_source=test');assert.equal(r.status,200);let html=await r.text();
for(const tag of [
  '<title>Atelier Sora — Butik Fashion &amp; Runway Interaktif</title>',
  '<link rel="canonical" href="https://unit.example/">',
  '<meta property="og:url" content="https://unit.example/">',
  '<meta property="og:type" content="website">',
  '<meta property="og:locale" content="id_ID">',
  '<meta property="og:image" content="https://unit.example/og-cover-v1.jpg">',
  '<meta property="og:image:type" content="image/jpeg">',
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  '<meta name="twitter:card" content="summary_large_image">'
])assert.ok(html.includes(tag),tag);
assert.equal((html.match(/property="og:title"/g)||[]).length,1);
assert.ok(!html.includes('SEO_HEAD_START'));
r=await call('/og-cover-v1.jpg');assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/jpeg');
const cover=Buffer.from(await r.arrayBuffer());assert.deepEqual(cover,readFileSync('public/og-cover-v1.jpg'));assert.ok(cover.length<300000);
r=await call('/og-cover-v1.jpg','HEAD');assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,0);
r=await call('/?preview=1');assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
r=await call('/admin');assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
r=await call('/api/store');let store=await r.json();assert.equal(store.data.looks.length,4);for(let item of [...store.data.looks,...store.data.products]){r=await call(item.image);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');assert.ok((await r.arrayBuffer()).byteLength>10000)}
assert.equal((await call('/api/admin/store')).status,401);
assert.equal((await call('/api/admin/login','POST',{key:'wrong'})).status,401);
assert.equal((await call('/api/admin/login','POST',{key:'test-only-not-production'},undefined,'https://foreign.example')).status,403);
r=await call('/api/admin/login','POST',{key:'test-only-not-production'});assert.equal(r.status,200);let cookie=r.headers.get('set-cookie').split(';')[0];assert.match(r.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);
r=await call('/api/admin/store','GET',undefined,cookie);assert.equal(r.status,200);let state=await r.json();state.data.settings.brand='CMS Test';r=await call('/api/admin/store','PUT',state,cookie);assert.equal(r.status,200);assert.equal((await r.json()).revision,2);
r=await call('/api/store');assert.equal((await r.json()).data.settings.brand,'CMS Test');
assert.equal((await call('/api/admin/store','PUT',state,cookie)).status,409);
// D1 must preserve manual display order and every look's product references.
state.revision=2;
state.data.products.reverse();
state.data.looks.reverse();
r=await call('/api/admin/store','PUT',state,cookie);assert.equal(r.status,200);assert.equal((await r.json()).revision,3);
r=await call('/api/store');assert.deepEqual((await r.json()).data,state.data);
state.revision=3;state.data.products[0].price=-5;assert.equal((await call('/api/admin/store','PUT',state,cookie)).status,422);
r=await call('/api/admin/media','GET',undefined,cookie);assert.equal((await r.json()).media.length,8);
let form=new FormData();form.append('file',new Blob([readFileSync('media/model-1.webp')],{type:'image/webp'}),'test.webp');let req=new Request(base+'/api/admin/media',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Length':'53000'},body:form});r=await worker.fetch(req,env);assert.equal(r.status,201);let uploaded=await r.json();assert.equal((await call(uploaded.url)).status,200);
// Upload a share image, save custom metadata and confirm crawler HTML is
// updated directly by the Worker; no JavaScript or schema migration needed.
form=new FormData();form.append('file',new Blob([cover],{type:'image/jpeg'}),'social-cover.jpg');
req=new Request(base+'/api/admin/media',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Length':'100000'},body:form});
r=await worker.fetch(req,env);assert.equal(r.status,201);const custom=await r.json();
state.data.products[0].price=store.data.products.at(-1).price;
Object.assign(state.data.settings,{seoTitle:'Butik "Sora" & <Koleksi>',seoDescription:'Fashion <modis> & elegan',ogImage:custom.url,ogImageAlt:'Foto koleksi baru'});
r=await call('/api/admin/store','PUT',state,cookie);assert.equal(r.status,200);assert.equal((await r.json()).revision,4);
r=await call('/');html=await r.text();
assert.ok(html.includes('<meta property="og:title" content="Butik &quot;Sora&quot; &amp; &lt;Koleksi&gt;">'));
assert.ok(html.includes('<meta name="description" content="Fashion &lt;modis&gt; &amp; elegan">'));
assert.ok(html.includes('<meta property="og:image" content="'+base+custom.url+'">'));
assert.ok(html.includes('<meta property="og:image:alt" content="Foto koleksi baru">'));
assert.ok(!html.includes('property="og:image:width"'),'Do not claim dimensions for custom uploads');
r=await call(custom.url);assert.equal(r.headers.get('content-type'),'image/jpeg');
state.revision=4;state.data.settings.ogImage='https://untrusted.invalid/cover.jpg';
assert.equal((await call('/api/admin/store','PUT',state,cookie)).status,422);
assert.equal((await call('/api/admin/logout','POST',undefined,cookie)).status,200);assert.equal((await call('/api/admin/store','GET',undefined,cookie)).status,401);
console.log('PASS: 8 media objects, public store, D1 save + revision, login, logout, invalid auth, CSRF, invalid data, media upload, health, HTML, server-rendered OG/Twitter, canonical, default JPEG and custom SEO validation');
