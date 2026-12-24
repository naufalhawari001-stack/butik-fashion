const frame=document.querySelector('#testFrame'),status=document.querySelector('#status'),metrics=document.querySelector('#metrics'),raw=document.querySelector('#raw'),result=document.querySelector('#result');
let mode='desktop',activeRun='',counter=0;
const units=(v,suffix='')=>v===null||v===undefined?'—':String(v)+suffix;
const fieldLabels=['LCP (lab)','CLS (lab)','INP (lab)','Interaksi terukur','Input delay terlama','Proses interaksi terlama','Delay paint terlama','Interval frame p95','Sampel frame interaksi','Frame p95 baseline','Sampel frame baseline','Long task terlama','FCP','TTFB','Permintaan gambar','Data gambar','Permintaan API katalog','Transfer browser','Overflow horizontal'];
const fields=fieldLabels.map(label=>{const el=document.createElement('div'),caption=document.createElement('span'),b=document.createElement('b');el.className='metric';caption.textContent=label;b.textContent='—';el.append(caption,b);metrics.append(el);return b});
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
function render(m){
  set(status,'Viewport aktual: '+m.viewport);
  const values=[units(m.lcp,' ms'),units(m.cls),m.inpUpperBound?'≤ '+units(m.inp,' ms'):units(m.inp,' ms'),units(m.interactions),units(m.slowest?.[0]?.inputDelay,' ms'),units(m.slowest?.[0]?.processing,' ms'),units(m.slowest?.[0]?.presentation,' ms'),units(m.frameP95,' ms'),units(m.frameSamples),units(m.idleFrameP95,' ms'),units(m.idleFrameSamples),units(m.longestTask,' ms'),units(m.fcp,' ms'),units(m.ttfb,' ms'),units(m.imageRequests),units(Math.round(m.imageBytes/1024),' KB'),units(m.apiRequests),units(Math.round(m.transferBytes/1024),' KB'),m.horizontalOverflow?'Ada':'Tidak'];
  fields.forEach((el,i)=>set(el,values[i]));set(raw,JSON.stringify(m,null,2));
  const ready=m.lcp!==null&&m.cls!==null&&m.inp!==null;
  const sparse=m.visibility!=='visible'||m.visibilityChanges>0||m.inpPartial||(m.frameSamples>0&&m.frameSamples<8)||(m.idleFrameSamples>0&&m.idleFrameSamples<8);
  set(result,(ready?(m.lcp<=2500&&m.cls<=.1&&m.inp<=200?'Target numerik lab tercapai.':'Ada target numerik lab yang belum tercapai.'):'Lakukan beberapa interaksi untuk mengukur INP.')+(sparse?' Sampel frame/interaksi terbatas atau tab tidak aktif; verifikasi dengan browser perangkat fisik.':''));
}
function load(next,reveal=false){mode=next;const mobile=mode==='mobile';frame.width=mobile?'390':'1280';frame.height=mobile?'844':'800';document.querySelector('#desktop').setAttribute('aria-pressed',String(!mobile));document.querySelector('#mobile').setAttribute('aria-pressed',String(mobile));set(status,'Menunggu hasil…');fields.forEach(el=>set(el,'—'));set(raw,'');set(result,'Menunggu hasil…');activeRun=Date.now()+'-'+(++counter);const run=activeRun;if(reveal)frame.scrollIntoView({block:'center',behavior:'instant'});requestAnimationFrame(()=>{if(run===activeRun)frame.src='/?perf=1&run='+run})}
document.querySelector('#desktop').onclick=()=>load('desktop',true);document.querySelector('#mobile').onclick=()=>load('mobile',true);document.querySelector('#reload').onclick=()=>load(mode,true);
addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==='atelier-perf'&&e.data.metrics?.run===activeRun)render(e.data.metrics)});
if(location.pathname==='/tes-performa'){const back=document.querySelector('#backLink');back.href='/';back.textContent='← Kembali ke website'}
load(new URLSearchParams(location.search).get('mode')==='mobile'?'mobile':'desktop');
