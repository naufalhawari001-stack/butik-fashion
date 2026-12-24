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
const rumPath=html.match(/<script async fetchpriority="low" src="(\/vitals\.js\?v=[a-f0-9]+)"/)[1];
r=await call(rumPath);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/immutable/);assert.match(await r.text(),/sendBeacon/);
assert.doesNotMatch(await (await call('/?perf=1')).text(),/src="\/vitals\.js/);
assert.doesNotMatch(await (await call('/?preview=1')).text(),/src="\/vitals\.js/);
assert.equal((await call('/admin/vitals')).status,302);
assert.equal((await call('/api/admin/vitals')).status,401);
// Critical rendering is complete in server HTML; no second catalog request.
const storeData=JSON.parse(html.match(/<script id="store-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
assert.equal(storeData.products.length,4);assert.equal(storeData.looks.length,4);assert.equal(storeData.settings.brand,'Atelier Sora');
assert.equal((html.match(/class="model ssr-model"/g)||[]).length,3);
assert.match(html,/src="\/media\/model-1.webp"[^>]+fetchpriority="high"/);
assert.match(html,/src="\/media\/model-2.webp"[^>]+fetchpriority="low"/);
assert.match(html,/src="\/media\/model-4.webp"[^>]+fetchpriority="low"/);
assert.doesNotMatch(html,/src="\/media\/model-3.webp"/);
assert.match(html,/data-look-product="coat"/);
assert.match(html,/data-look="0" aria-current="true"/);
const scriptPath=html.match(/src="(\/app\.js\?v=[a-f0-9]+)"/)[1];
r=await call(scriptPath);assert.match(r.headers.get('cache-control'),/immutable/);const appTag=r.headers.get('etag'),appText=await r.text();assert.match(appText,/function runwayTransform/);assert.match(appText,/JSON.parse\(embedded.textContent\)/);
r=await worker.fetch(new Request(base+scriptPath,{headers:{'If-None-Match':appTag}}),env);assert.equal(r.status,304);assert.equal(await r.text(),'');
r=await call('/app.js?v=old');assert.doesNotMatch(r.headers.get('cache-control'),/immutable/);
for(const path of ['/koleksi','/cerita','/produk/coat/ivory-tailored-coat']){
  r=await call(path);const content=await r.text();assert.doesNotMatch(content,/src="\/media\/model-/);assert.match(content,/id="store-data"/);
}
r=await call('/koleksi');assert.match(await r.text(),/data-card="coat"/);
r=await call('/?perf=1');assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');assert.match(await r.text(),/src="\/perf-probe\.js\?v=[a-f0-9]+"/);
r=await call('/');assert.doesNotMatch(await r.text(),/src="\/perf-probe\.js\?v=[a-f0-9]+"/);
assert.equal((await call('/admin/performance')).status,302);
r=await call('/tes-performa?mode=mobile');assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');assert.match(await r.text(),/Tes performa website/);
assert.equal((await call('/api/admin/store')).status,401);

r=await worker.fetch(new Request(base+'/media/model-1.webp',{headers:{'If-None-Match':'"test"'}}),env);assert.equal(r.status,304);assert.equal(await r.text(),'');
// Test public edge cache, conditional hits, and bypass without real R2 writes.
const edge=new Map(),jobs=[];globalThis.caches={default:{match:async request=>edge.get(request.url)?.clone(),put:async(request,response)=>{const bytes=await response.arrayBuffer();edge.set(request.url,new Response(bytes,{headers:response.headers}))}}};
const ctx={waitUntil:p=>jobs.push(p)};
let reads=0;const mediaGet=env.MEDIA.get;env.MEDIA.get=async k=>{reads++;return mediaGet(k)};
r=await worker.fetch(new Request(base+'/media/model-1.webp'),env,ctx);assert.equal(r.headers.get('x-atelier-cache'),'MISS');await r.arrayBuffer();await Promise.all(jobs);
r=await worker.fetch(new Request(base+'/media/model-1.webp?any=1'),env,ctx);assert.equal(r.headers.get('x-atelier-cache'),'HIT');assert.equal(reads,1);await r.arrayBuffer();
r=await worker.fetch(new Request(base+'/media/model-1.webp',{headers:{'If-None-Match':'"test"'}}),env,ctx);assert.equal(r.status,304);
r=await worker.fetch(new Request(base+'/media/model-1.webp',{headers:{'Cache-Control':'no-cache'}}),env,ctx);assert.equal(r.headers.get('x-atelier-cache'),'MISS');assert.equal(reads,2);await r.arrayBuffer();await Promise.all(jobs);delete globalThis.caches;env.MEDIA.get=mediaGet;
console.log('PASS: SSR hydration/critical and deferred media, no runway requests on other pages, versioned assets/ETag, optional local probe, public media edge cache');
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
r=await call('/admin/vitals','GET',undefined,cookie);assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');assert.match(await r.text(),/Monitoring Core Web Vitals/);
r=await call('/api/admin/vitals','GET',undefined,cookie);assert.equal(r.status,200);assert.equal((await r.json()).todaySamples,0);
r=await worker.fetch(new Request(base+'/api/vitals',{method:'POST',headers:{Origin:base,'Content-Type':'text/plain','User-Agent':'Mozilla/5.0 Chrome/130.0',Referer:base+'/'},body:JSON.stringify({v:1,device:'desktop',page:'home',lcp:1800,inp:80,cls:0})}),env);assert.equal(r.status,204);
r=await call('/api/admin/vitals?days=7&page=home','GET',undefined,cookie);assert.equal(r.status,200);let vitals=await r.json();assert.equal(vitals.todaySamples,1);assert.equal(vitals.devices[0].metrics.inp.p75,80);assert.equal(vitals.devices[0].metrics.cls.p75,0);
r=await call('/admin/performance','GET',undefined,cookie);assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');assert.match(await r.text(),/Tes performa website/);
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
r=await call('/api/admin/media','GET',undefined,cookie);assert.equal((await r.json()).media.length,media.size);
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

console.log('PASS: media inventory, public store, D1 save + revision, login, logout, invalid auth, CSRF, invalid data, media upload, health, HTML, server-rendered OG/Twitter, canonical, default JPEG and custom SEO validation');

// Public SSR, indexability, schema and all canonical routes use live published data.
state.data.settings.ogImage=custom.url;
r=await call('/sitemap.xml');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/application\/xml/);
let xml=await r.text();assert.match(xml,/<loc>https:\/\/unit.example\/koleksi<\/loc>/);assert.match(xml,/<loc>https:\/\/unit.example\/produk\/coat\/ivory-tailored-coat<\/loc>/);
assert.equal((xml.match(/<loc>/g)||[]).length,7);assert.doesNotMatch(xml,/admin|preview/);
r=await call('/robots.txt');assert.match(await r.text(),/Sitemap: https:\/\/unit.example\/sitemap.xml/);
r=await call('/koleksi');html=await r.text();assert.match(html,/<section id="catalog" class="page-section">/);assert.match(html,/<section id="runway" class="runway" hidden>/);assert.match(html,/href="\/produk\/coat\/ivory-tailored-coat"/);assert.match(html,/<title>Koleksi Fashion — CMS Test<\/title>/);assert.match(html,/<link rel="canonical" href="https:\/\/unit.example\/koleksi">/);
r=await call('/cerita');html=await r.text();assert.match(html,/<section id="about" class="page-section about">/);assert.ok(html.includes(state.data.settings.about));assert.match(html,/<title>Cerita Butik — CMS Test<\/title>/);
r=await call('/produk/coat');assert.equal(r.status,301);assert.equal(r.headers.get('location'),base+'/produk/coat/ivory-tailored-coat');
r=await call('/produk/coat/ivory-tailored-coat');html=await r.text();assert.match(html,/<h1>Ivory Tailored Coat<\/h1>/);assert.match(html,/<section id="product" class="page-section product-page">/);assert.match(html,/599\.000/);assert.match(html,/<meta property="og:type" content="product">/);
let schema=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);let product=schema['@graph'].find(v=>v['@type']==='Product');
assert.equal(product.name,'Ivory Tailored Coat');assert.equal(product.offers.price,599000);assert.equal(product.offers.priceCurrency,'IDR');assert.equal(product.offers.availability,'https://schema.org/InStock');assert.equal(product.url,base+'/produk/coat/ivory-tailored-coat');
assert.equal((await call('/produk/missing/anything')).status,404);
assert.equal((await call('/produk/coat/ivory-tailored-coat','HEAD')).status,200);
assert.equal((await call('/koleksi/')).headers.get('location'),base+'/koleksi');
// Validate optional settings, slug, no external media, and activation safety.
const p=state.data.products.find(p=>p.id==='coat');
Object.assign(p,{seoSlug:'coat-baru',seoTitle:'Mantel <baru>',seoDescription:'Deskripsi SEO mantel',imageAlt:'Mantel warna ivory',seoNoindex:true,stock:0});
Object.assign(state.data.settings,{seoDomain:'butik.example',seoDomainActive:false,seoRedirect:false,googleVerification:'token_123',catalogSeoTitle:'Koleksi unik',aboutSeoDescription:'Cerita SEO baru',catalogNoindex:true});
r=await call('/api/admin/store','PUT',state,cookie);assert.equal(r.status,200);state.revision++;
r=await call('/produk/coat/ivory-tailored-coat');assert.equal(r.status,301);assert.equal(r.headers.get('location'),base+'/produk/coat/coat-baru');
r=await call('/produk/coat/coat-baru');html=await r.text();assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');assert.match(html,/<title>Mantel &lt;baru&gt;<\/title>/);assert.match(html,/alt="Mantel warna ivory"/);assert.match(html,/Deskripsi SEO mantel/);assert.doesNotMatch(html,/application\/ld\+json/);
r=await call('/');html=await r.text();assert.match(html,/<link rel="canonical" href="https:\/\/unit.example\/">/);assert.match(html,/name="google-site-verification" content="token_123"/);
r=await call('/sitemap.xml');xml=await r.text();assert.doesNotMatch(xml,/coat-baru|\/koleksi<\/loc>/);
p.seoSlug='bad/path';assert.equal((await call('/api/admin/store','PUT',state,cookie)).status,422);p.seoSlug='coat-baru';
state.data.settings.seoDomain='https://butik.example/path';assert.equal((await call('/api/admin/store','PUT',state,cookie)).status,422);state.data.settings.seoDomain='butik.example';
state.data.settings.seoRedirect=true;assert.equal((await call('/api/admin/store','PUT',state,cookie)).status,422);
state.data.settings.seoDomainActive=true;p.seoNoindex=false;state.data.settings.catalogNoindex=false;
r=await call('/api/admin/store','PUT',state,cookie);assert.equal(r.status,200);state.revision++;
r=await call('/');html=await r.text();assert.match(html,/<link rel="canonical" href="https:\/\/butik.example\/">/);
r=await call('/sitemap.xml');assert.match(await r.text(),/https:\/\/butik.example\/produk\/coat\/coat-baru/);
r=await worker.fetch(new Request('https://butik-fashion.naufalhawari001.workers.dev/produk/coat/coat-baru?utm_source=test'),env);assert.equal(r.status,301);assert.equal(r.headers.get('location'),'https://butik.example/produk/coat/coat-baru?utm_source=test');
r=await worker.fetch(new Request('https://butik-fashion.naufalhawari001.workers.dev/?preview=1'),env);assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
r=await worker.fetch(new Request('https://butik-fashion.naufalhawari001.workers.dev/admin'),env);assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
r=await call('/produk/coat/coat-baru');html=await r.text();schema=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);product=schema['@graph'].find(v=>v['@type']==='Product');assert.equal(product.offers.availability,'https://schema.org/OutOfStock');
state.data.settings.seoNoindex=true;
r=await call('/api/admin/store','PUT',state,cookie);assert.equal(r.status,200);
assert.equal((await call('/sitemap.xml')).status,404);assert.equal((await call('/')).headers.get('x-robots-tag'),'noindex, nofollow');assert.doesNotMatch(await (await call('/robots.txt')).text(),/Sitemap:/);
assert.equal((await call('/api/admin/logout','POST',undefined,cookie)).status,200);assert.equal((await call('/api/admin/store','GET',undefined,cookie)).status,401);
console.log('PASS: SSR home/catalog/about/product, crawlable links, stable slug redirects, XML sitemap and robots, JSON-LD real prices/stock, page/global noindex, domain canonical/redirect, Google verification, strict validation');
