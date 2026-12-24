import {readFileSync} from 'node:fs';
import '../build.mjs';

// Deploy only the existing butik Worker. Retain runtime bindings and secrets;
// neither the admin key nor its hash needs to leave Cloudflare.
const token=process.env.CLOUDFLARE_API_TOKEN;
const account=process.env.CLOUDFLARE_ACCOUNT_ID || 'f7d4e47cc81ad1a21981b162efa54ded';
const name='butik-fashion';
if(!token)throw Error('Set CLOUDFLARE_API_TOKEN in the build environment, never in Git.');
const endpoint='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account)+'/workers/scripts/'+name;
const headers={Authorization:'Bearer '+token};
async function request(url,init={}){
  const response=await fetch(url,{...init,headers:{...headers,...init.headers}});
  const r=await response.json();
  if(!response.ok||!r.success)throw Error('Cloudflare API '+response.status+': '+JSON.stringify(r.errors));
  return r.result;
}
const settings=await request(endpoint+'/settings');
const expected={DB:'d1',MEDIA:'r2_bucket',ADMIN_KEY_HASH:'secret_text'};
for(const [key,type] of Object.entries(expected)){
  if(!settings.bindings?.some(b=>b.name===key&&b.type===type))throw Error('Deployment cancelled: required existing binding '+key+' not found.');
}
const form=new FormData();
const metadata={main_module:'worker.mjs',compatibility_date:settings.compatibility_date||'2026-01-01',compatibility_flags:settings.compatibility_flags||[],keep_bindings:['d1','r2_bucket','secret_text','plain_text'],bindings:[]};
form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));
for(const file of ['worker.mjs','assets.mjs','seo.mjs','runway.mjs','vitals.mjs'])form.append(file,new Blob([readFileSync('src/'+file)],{type:'application/javascript+module'}),file);
const deployed=await request(endpoint,{method:'PUT',body:form});
console.log('Worker deployed:',deployed.id,deployed.deployment_id);
const after=await request(endpoint+'/settings');
for(const [key,type] of Object.entries(expected)){
  if(!after.bindings?.some(b=>b.name===key&&b.type===type))throw Error('Deployment verification failed: binding '+key+' missing.');
}
console.log('D1, R2, and admin secret bindings verified. Existing routes unchanged.');
