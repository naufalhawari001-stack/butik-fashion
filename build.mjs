import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,20);
const names={'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/admin':['admin.html','text/html; charset=utf-8'],'/admin.js':['admin.js','text/javascript; charset=utf-8'],'/admin/performance':['performance.html','text/html; charset=utf-8'],'/performance.js':['performance.js','text/javascript; charset=utf-8'],'/perf-probe.js':['perf-probe.js','text/javascript; charset=utf-8'],'/vitals.js':['vitals.js','text/javascript; charset=utf-8'],'/admin/vitals':['vitals-dashboard.html','text/html; charset=utf-8'],'/vitals-dashboard.js':['vitals-dashboard.js','text/javascript; charset=utf-8']};
const entries={};
for(const [path,[name,type]] of Object.entries(names)){
  if(type.includes('html'))continue;
  let content=readFileSync('public/'+name,'utf8');
  if(path==='/app.js')content=content.replace('/* RUNWAY_MATH */',()=>readFileSync('src/runway.mjs','utf8').replace(/^export /gm,'')).replace('/* ORDER_HELPERS */',()=>readFileSync('src/order.mjs','utf8').replace(/^export /gm,''));
  if(path==='/vitals.js')content=content.replace('/* WEB_VITALS_BUNDLE */',()=>readFileSync('vendor/web-vitals-6.2.3.iife.js','utf8'));
  entries[path]={type,content,version:hash(content)};
}
for(const [path,[name,type]] of Object.entries(names)){
  if(!type.includes('html'))continue;
  const content=readFileSync('public/'+name,'utf8').replace(/(src|href)="(\/(?:style\.css|app\.js|admin\.js|performance\.js|vitals-dashboard\.js))(?:\?v=[a-zA-Z0-9]+)?"/g,(_,attr,asset)=>attr+'="'+asset+'?v='+entries[asset].version+'"');
  entries[path]={type,content,version:hash(content)};
}
const cover=readFileSync('public/og-cover-v1.jpg');entries['/og-cover-v1.jpg']={type:'image/jpeg',base64:cover.toString('base64'),version:hash(cover)};
writeFileSync('src/assets.mjs','export default '+JSON.stringify(entries)+';\n');
