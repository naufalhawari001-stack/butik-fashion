import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise the actual admin event handlers with a lightweight DOM/API double.
// No credentials, production records or browser installation are needed.
const initial=JSON.parse(readFileSync('seed.json','utf8'));
const media=[{key:'model-1.webp',filename:'model-1.webp'}];
const elements=new Map(),handlers={},focusLog=[],requests=[];
let persisted=structuredClone(initial),revision=1;
const element=selector=>{
  if(!elements.has(selector))elements.set(selector,{
    selector,innerHTML:'',textContent:'',className:'',
    classList:{toggle(){}},getAttribute(){return ''},
    addEventListener(type,handler){handlers[type]=handler},
    scrollIntoView(){focusLog.push(['scroll',selector])},
    focus(){focusLog.push(['focus',selector])},
    select(){focusLog.push(['select',selector])},
    contentWindow:{postMessage(){}}
  });
  return elements.get(selector);
};
const tabs=['settings','products','looks','media'].map(tab=>({...element(tab),dataset:{tab}}));
const ctx=vm.createContext({
  document:{querySelector:element,querySelectorAll:()=>tabs},
  crypto,FormData,location:{origin:'https://test.invalid'},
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
  const button={dataset:{new:list},closest:s=>s==='button'?button:null};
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
