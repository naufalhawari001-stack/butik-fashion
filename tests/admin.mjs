import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the actual admin event handlers with a lightweight DOM/API double.
// No credentials, production records or browser installation are needed.
const initial=JSON.parse(readFileSync('seed.json','utf8'));
const media=[{key:'model-1.webp',filename:'model-1.webp',mime:'image/webp'},{key:'social.jpg',filename:'social.jpg',mime:'image/jpeg'}];
const elements=new Map(),handlers={},focusLog=[],requests=[],previewMessages=[];
let persisted=structuredClone(initial),revision=1,dragRows=[];
const element=selector=>{
  if(!elements.has(selector))elements.set(selector,{
    selector,innerHTML:'',textContent:'',className:'',
    classList:{toggle(){}},getAttribute(){return ''},
    addEventListener(type,handler){handlers[type]=handler},
    scrollIntoView(){focusLog.push(['scroll',selector])},
    focus(){focusLog.push(['focus',selector])},
    select(){focusLog.push(['select',selector])},
    contentWindow:{postMessage(message){previewMessages.push(structuredClone(message));}}
  });
  return elements.get(selector);
};
const tabs=['settings','seo','products','looks','media'].map(tab=>({...element(tab),dataset:{tab}}));
const ctx=vm.createContext({
  document:{querySelector:element,querySelectorAll:selector=>selector==='[data-sort-row]'?dragRows:tabs},
  crypto,FormData,innerHeight:900,scrollY:0,location:{origin:'https://test.invalid'},
  fetch:async(path,options={})=>{
    requests.push([path,options.method||'GET']);
    if(path==='/api/admin/media')return {ok:true,json:async()=>({media})};
    if(options.method==='PUT'){
      const body=JSON.parse(options.body);
      assert.equal(body.revision,revision);
      persisted=body.data;
      return {ok:true,json:async()=>({revision:++revision})};
    }
    return {ok:true,json:async()=>({data:structuredClone(persisted),revision})};
  },
  setTimeout,clearTimeout,addEventListener(){},confirm:()=>true,console
});
vm.runInContext(readFileSync('public/admin.js','utf8'),ctx);
await new Promise(resolve=>setImmediate(resolve));
const state=()=>JSON.parse(vm.runInContext('JSON.stringify(data)',ctx));
const go=list=>tabs.find(t=>t.dataset.tab===list).onclick();
const add=list=>{
  const button={dataset:{new:list},hasAttribute:()=>false,closest:s=>s==='button'?button:null};
  handlers.click({target:button});
};
const rename=(list,index,value)=>{
  const heading={firstChild:{nodeValue:''}};
  const row={dataset:{list,index:String(index)},querySelector:()=>heading};
  handlers.input({target:{dataset:{key:'name'},value,type:'text',closest:()=>row}});
  assert.equal(heading.firstChild.nodeValue,value);
};
for(const [list,label] of [['products','Produk'],['looks','Look']]){
  go(list);
  const before=state()[list];
  add(list);
  let after=state()[list];
  assert.equal(after.length,before.length+1);
  assert.equal(after[0].name,label+' baru');
  assert.deepEqual(after.slice(1),before);
  assert.match(element('#editor').innerHTML,new RegExp('data-index="0"><h3>'+label+' baru'));
  assert.match(element('#status').textContent,/paling atas/);
  const selector='[data-list="'+list+'"][data-index="0"] [data-key="name"]';
  assert.deepEqual(focusLog.slice(-3),[['scroll',selector],['focus',selector],['select',selector]]);
  add(list);add(list);
  assert.deepEqual(state()[list],after);
  assert.match(element('#status').textContent,/sudah ditambahkan/);
  go('settings');go(list);add(list);
  assert.deepEqual(state()[list],after);
  rename(list,0,label+' pertama');
  add(list);
  after=state()[list];
  assert.equal(after.length,before.length+2);
  assert.equal(after[0].name,label+' baru');
  assert.equal(after[1].name,label+' pertama');
  rename(list,0,label+' kedua');
}
assert.ok(!requests.some(([,method])=>method==='PUT'),'Draft must not auto-publish');
await element('#save').onclick();
assert.equal(persisted.products[0].name,'Produk kedua');
assert.equal(persisted.looks[0].name,'Look kedua');
assert.match(element('#status').textContent,/Terbit!/);
console.log('PASS: new products and looks first, focus/select/scroll, repeat-click guard, rename, tab changes, draft-only and published order');

const toggleSort=()=>{
  const button={dataset:{},hasAttribute:key=>key==='data-sort-toggle',closest:selector=>selector==='button'?button:null};
  handlers.click({target:button});
};
const makeRow=(list,index)=>{
  const classes=new Set();
  const row={
    dataset:{list,index:String(index),id:state()[list][index].id},
    classList:{add:(...args)=>args.forEach(x=>classes.add(x)),remove:(...args)=>args.forEach(x=>classes.delete(x)),contains:x=>classes.has(x)},
    closest:s=>s==='[data-sort-row]'?row:null,
    getBoundingClientRect:()=>({top:100+index*70,height:60,left:100,right:500})
  };
  return row;
};
const moveButton=(list,index,delta)=>{
  const row=makeRow(list,index);
  const button={dataset:{move:String(delta)},hasAttribute:()=>false,closest:s=>s==='button'?button:s==='[data-list]'?row:null};
  handlers.click({target:button});
};
const drag=(list,from,target,after,{cancel=false,touch=false,outside=false,tap=false}={})=>{
  dragRows=state()[list].map((_,index)=>makeRow(list,index));
  const source=dragRows[from],destination=dragRows[target];
  let captured=false;
  const handle={
    closest:s=>s==='[data-sort-row]'?source:s==='.sort-handle'?handle:null,
    setPointerCapture(){captured=true},hasPointerCapture(){return captured},releasePointerCapture(){captured=false}
  };
  const event=(x,y)=>({target:handle,clientX:x,clientY:y,pointerId:1,pointerType:touch?'touch':'mouse',isPrimary:true,button:0,preventDefault(){}});
  const origin=event(114,130+from*70);
  handlers.pointerdown(origin);
  assert.equal(captured,true);
  if(tap){
    handlers.pointerup(origin);
    return;
  }
  const end=event(outside?600:420,100+target*70+(after?51:5));
  handlers.pointermove(end);
  assert.equal(source.classList.contains('dragging'),true);
  if(from!==target&&!outside){
    // For an after-boundary, the next row can show the equivalent before marker.
    const marked=dragRows.some(row=>row.classList.contains('drop-before')||row.classList.contains('drop-after'));
    assert.equal(marked,true);
  }
  if(cancel)handlers.pointercancel(end);else handlers.pointerup(end);
  assert.equal(captured,false);
  assert.equal(source.classList.contains('dragging'),false);
  assert.ok(dragRows.every(row=>!row.classList.contains('drop-before')&&!row.classList.contains('drop-after')));
};
const writesBefore=requests.filter(([,method])=>method==='PUT').length;
for(const list of ['products','looks']){
  go(list);
  const before=state()[list];
  assert.match(element('#editor').innerHTML,/data-sort-toggle/);
  // Up/down buttons work in the full form as well as in compact mode.
  moveButton(list,0,1);
  assert.deepEqual(state()[list].map(x=>x.id),[before[1].id,before[0].id,...before.slice(2).map(x=>x.id)]);
  moveButton(list,1,-1);
  assert.deepEqual(state()[list],before);
  toggleSort();
  assert.match(element('#editor').innerHTML,/class="sort-list"/);
  assert.match(element('#editor').innerHTML,/class="sort-handle" draggable="false"/);
  assert.doesNotMatch(element('#editor').innerHTML,/data-key="name"/);
  moveButton(list,0,-1);
  moveButton(list,before.length-1,1);
  assert.deepEqual(state()[list],before);
  drag(list,0,before.length-1,true);
  assert.deepEqual(state()[list], [...before.slice(1),before[0]]);
  assert.match(element('#status').textContent,/dipindahkan ke urutan/);
  drag(list,before.length-1,0,false,{touch:true});
  assert.deepEqual(state()[list],before);
  drag(list,0,2,true,{cancel:true});
  assert.deepEqual(state()[list],before);
  drag(list,0,2,true,{outside:true});
  assert.deepEqual(state()[list],before);
  drag(list,0,0,false,{tap:true});
  assert.deepEqual(state()[list],before);
  drag(list,0,2,false);
  assert.deepEqual(state()[list],[before[1],before[0],...before.slice(2)]);
  moveButton(list,1,1);
  assert.deepEqual(state()[list],[before[1],before[2],before[0],...before.slice(3)]);
  const ordered=state()[list];
  toggleSort();
  assert.match(element('#editor').innerHTML,/data-key="name"/);
  assert.deepEqual(state()[list],ordered);
}
assert.equal(requests.filter(([,method])=>method==='PUT').length,writesBefore);
const sorted=state();
await new Promise(resolve=>setTimeout(resolve,180));
assert.deepEqual(previewMessages.at(-1).data,sorted);
await element('#save').onclick();
assert.deepEqual(persisted,sorted);
await vm.runInContext('load()',ctx);
assert.deepEqual(state(),sorted);
console.log('PASS: compact ordering UI, pointer drag mouse/touch before/after, button reorder, boundaries/cancel, draft order, live preview and publish/reload without changing IDs');

go('settings');
assert.match(element('#editor').innerHTML,/data-open-seo/);
go('seo');
assert.match(element('#editor').innerHTML,/data-key="seoTitle"/);
assert.match(element('#editor').innerHTML,/data-key="seoDescription"/);
assert.match(element('#editor').innerHTML,/data-key="ogImage"/);
assert.match(element('#editor').innerHTML,/og-cover-v1.jpg/);
assert.match(element('#editor').innerHTML,/social.jpg/);
const imagePreview={src:''};
for(const [key,value] of [['seoTitle','SEO butik'],['seoDescription','Koleksi busana'],['ogImage','/media/social.jpg'],['ogImageAlt','Foto koleksi']]){
  handlers.input({target:{dataset:{key},type:'text',value,closest:()=>null,previousElementSibling:imagePreview}});
}
assert.equal(imagePreview.src,'/media/social.jpg');
await element('#save').onclick();
assert.equal(persisted.settings.seoTitle,'SEO butik');
assert.equal(persisted.settings.ogImage,'/media/social.jpg');
console.log('PASS: optional CMS SEO fields, image selection and draft publishing');

// Domain, per-page SEO, product image alt, indexability and stable links are editable.
for(const key of ['seoDomain','seoDomainActive','seoRedirect','seoNoindex','googleVerification','catalogSeoTitle','catalogSeoDescription','aboutSeoTitle','aboutSeoDescription','seoLogo'])assert.match(element('#editor').innerHTML,new RegExp('data-key="'+key+'"'));
const setSetting=(key,value)=>handlers.input({target:{dataset:{key},type:typeof value==='boolean'?'checkbox':'text',value,checked:value,closest:()=>null,previousElementSibling:imagePreview}});
setSetting('seoDomain','BUTIK.EXAMPLE');setSetting('googleVerification','token_123');setSetting('catalogSeoTitle','Koleksi butik');setSetting('aboutSeoDescription','Cerita kami');
assert.equal(state().settings.seoDomain,'butik.example');assert.equal(state().settings.seoDomainActive,undefined);
setSetting('seoDomainActive',true);setSetting('seoRedirect',true);setSetting('seoDomainActive',false);
assert.equal(state().settings.seoRedirect,false);setSetting('seoNoindex',true);
assert.match(element('#indexStatus').textContent,/dinonaktifkan/);
setSetting('seoNoindex',false);
go('products');assert.match(element('#editor').innerHTML,/SEO produk/);
const productRow={dataset:{list:'products',index:'0'},querySelector:()=>({textContent:''})};
for(const [key,value] of [['seoSlug','baju-baru'],['seoTitle','Judul produk'],['imageAlt','Foto baju'],['seoNoindex',true]])handlers.input({target:{dataset:{key},type:typeof value==='boolean'?'checkbox':'text',value,checked:value,closest:()=>productRow,previousElementSibling:imagePreview}});
assert.equal(state().products[0].seoSlug,'baju-baru');assert.equal(state().products[0].seoNoindex,true);
go('looks');assert.match(element('#editor').innerHTML,/data-key="imageAlt"/);
await element('#save').onclick();await vm.runInContext('load()',ctx);
assert.equal(state().settings.googleVerification,'token_123');assert.equal(state().products[0].imageAlt,'Foto baju');assert.equal(state().settings.seoDomainActive,false);
console.log('PASS: SEO dashboard, domain settings, indexing, custom page titles, stable product slug, image alt and persistence');
