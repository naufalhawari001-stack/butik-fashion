// Opt-in, local-only lab diagnostics. No analytics beacon or server storage.
(()=>{
  const supported=typeof PerformanceObserver!=='undefined'?PerformanceObserver.supportedEntryTypes||[]:[];
  let lcp=null,cls=0,session=0,firstShift=null,lastShift=null,maxInteraction=null,frameP95=null,sampling=false;
  const run=new URLSearchParams(location.search).get('run');
  const interactions=new Map();
  const watch=(type,callback,options={})=>{
    if(!supported.includes(type))return;
    try{new PerformanceObserver(list=>{callback(list.getEntries());reportSoon()}).observe({type,buffered:true,...options})}catch{}
  };
  watch('largest-contentful-paint',entries=>{for(const entry of entries)lcp=entry.startTime});
  watch('layout-shift',entries=>{for(const entry of entries){if(entry.hadRecentInput)continue;const t=entry.startTime;if(firstShift===null||t-lastShift>=1000||t-firstShift>=5000){firstShift=t;session=0}lastShift=t;session+=entry.value;cls=Math.max(cls,session)}});
  watch('event',entries=>{for(const entry of entries){if(!entry.interactionId)continue;interactions.set(entry.interactionId,Math.max(interactions.get(entry.interactionId)||0,entry.duration));maxInteraction=Math.max(...interactions.values())}},{durationThreshold:16});
  const round=v=>typeof v==='number'&&Number.isFinite(v)?Math.round(v):null;
  function collect(){
    const nav=performance.getEntriesByType('navigation')[0];
    const paints=performance.getEntriesByType('paint');
    const resources=performance.getEntriesByType('resource').filter(e=>new URL(e.name).origin===location.origin&&!new URL(e.name).pathname.includes('perf-probe'));
    const images=resources.filter(e=>e.initiatorType==='img'||new URL(e.name).pathname.startsWith('/media/'));
    const unique=new Set(images.map(e=>new URL(e.name).pathname));
    return {run,frameP95,viewport:innerWidth+' × '+innerHeight,ttfb:round(nav?.responseStart),fcp:round(paints.find(e=>e.name==='first-contentful-paint')?.startTime),lcp:round(lcp),cls:supported.includes('layout-shift')?Number(cls.toFixed(4)):null,interaction:round(maxInteraction),interactions:interactions.size,resources:resources.length,apiRequests:resources.filter(e=>new URL(e.name).pathname==='/api/store').length,imageRequests:unique.size,imagePaths:[...unique],imageBytes:images.reduce((sum,e)=>sum+(e.encodedBodySize||0),0),transferBytes:(nav?.transferSize||0)+resources.reduce((sum,e)=>sum+(e.transferSize||0),0),loadedImages:[...document.images].filter(i=>i.complete&&i.naturalWidth>0).length,look:document.querySelector('#lookName')?.textContent??'',horizontalOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,route:location.pathname};
  }
  let scheduled=false;
  function report(){scheduled=false;const metrics=collect();if(parent!==window)parent.postMessage({type:'atelier-perf',metrics},location.origin);else{let el=document.getElementById('perf-local');if(!el&&document.body){el=document.createElement('pre');el.id='perf-local';el.style.cssText='position:fixed;right:6px;bottom:6px;z-index:1000;background:#fff;color:#111;font:11px monospace;padding:6px;max-width:96vw;white-space:pre-wrap;pointer-events:none';document.body.append(el)}if(el)el.textContent=JSON.stringify(metrics,null,1)}}
  function reportSoon(){if(scheduled)return;scheduled=true;setTimeout(report,100)}
  addEventListener('load',reportSoon,{once:true});
  function sampleFrames(e){
    reportSoon();
    if(sampling||!e.target?.closest?.('#stage, #next, #prev, .dot'))return;
    sampling=true;let previous=0,start=0,intervals=[];
    const tick=t=>{if(!start)start=t;if(previous)intervals.push(t-previous);previous=t;if(t-start<1300)requestAnimationFrame(tick);else{sampling=false;intervals.sort((a,b)=>a-b);frameP95=round(intervals[Math.max(0,Math.ceil(intervals.length*.95)-1)]);reportSoon()}};
    requestAnimationFrame(tick);
  }
  addEventListener('pointerup',sampleFrames,{passive:true});
  addEventListener('keydown',sampleFrames,{passive:true});
  const poll=setInterval(report,500);setTimeout(()=>clearInterval(poll),12000);
  reportSoon();
})();
