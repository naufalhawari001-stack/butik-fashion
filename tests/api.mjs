import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync,readdirSync} from 'node:fs';import {createHash} from 'node:crypto';import worker from '../src/worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync('schema.sql','utf8'));db.prepare('INSERT INTO storefront(id,data) VALUES(1,?)').run(readFileSync('seed.json','utf8'));let media=new Map();for(const k of readdirSync('media')){let b=readFileSync('media/'+k);media.set(k,b);db.prepare('INSERT INTO media(key,filename,mime,bytes) VALUES(?,?,?,?)').run(k,k,'image/webp',b.length)}
function prepare(sql,params=[]){return {bind:(...args)=>prepare(sql,args),first:async()=>db.prepare(sql).get(...params),all:async()=>({results:db.prepare(sql).all(...params)}),run:async()=>({meta:db.prepare(sql).run(...params)})}}
const env={DB:{prepare,batch:async stmts=>Promise.all(stmts.map(s=>s.run()))},MEDIA:{get:async k=>media.has(k)?{body:media.get(k),httpMetadata:{contentType:'image/webp'},httpEtag:'"test"'}:null,put:async(k,b)=>media.set(k,b),delete:async k=>media.delete(k)},ADMIN_KEY_HASH:createHash('sha256').update('test-only-not-production').digest('hex')};
const base='https://unit.example',call=(path,method='GET',body,cookie,origin=base)=>worker.fetch(new Request(base+path,{method,headers:{'Content-Type':'application/json','Origin':origin,...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);
let r=await call('/api/health');assert.equal(r.status,200);assert.equal((await r.json()).database,true);
r=await call('/');assert.equal(r.status,200);assert.match(await r.text(),/Atelier Sora/);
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
assert.equal((await call('/api/admin/logout','POST',undefined,cookie)).status,200);assert.equal((await call('/api/admin/store','GET',undefined,cookie)).status,401);
console.log('PASS: 8 media objects, public store, D1 save + revision, login, logout, invalid auth, CSRF, invalid data, media upload, health, HTML');
