const frame=document.querySelector('#testFrame'),status=document.querySelector('#status'),metrics=document.querySelector('#metrics'),raw=document.querySelector('#raw');
let mode='desktop';
const units=(v,suffix='')=>v===null||v===undefined?'—':String(v)+suffix;
function render(m){
  status.textContent='Viewport aktual: '+m.viewport;
  const rows=[['LCP (lab)',units(m.lcp,' ms')],['CLS (lab)',units(m.cls)],['Interaksi terlama (lab)',units(m.interaction,' ms')],['FCP',units(m.fcp,' ms')],['TTFB',units(m.ttfb,' ms')],['Permintaan gambar',units(m.imageRequests)],['Data gambar',units(Math.round(m.imageBytes/1024),' KB')],['Permintaan API katalog',units(m.apiRequests)],['Transfer browser',units(Math.round(m.transferBytes/1024),' KB')],['Overflow horizontal',m.horizontalOverflow?'Ada':'Tidak']];
  metrics.replaceChildren(...rows.map(([label,value])=>{const el=document.createElement('div'),caption=document.createElement('span'),b=document.createElement('b');el.className='metric';caption.textContent=label;b.textContent=value;el.append(caption,b);return el}));raw.textContent=JSON.stringify(m,null,2);
}
function load(next){mode=next;const mobile=mode==='mobile';frame.width=mobile?'390':'1280';frame.height=mobile?'844':'800';document.querySelector('#desktop').setAttribute('aria-pressed',String(!mobile));document.querySelector('#mobile').setAttribute('aria-pressed',String(mobile));status.textContent='Menunggu hasil…';metrics.replaceChildren();raw.textContent='';frame.src='/?perf=1&run='+Date.now()}
document.querySelector('#desktop').onclick=()=>load('desktop');document.querySelector('#mobile').onclick=()=>load('mobile');document.querySelector('#reload').onclick=()=>load(mode);
addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==='atelier-perf')render(e.data.metrics)});
load('desktop');
