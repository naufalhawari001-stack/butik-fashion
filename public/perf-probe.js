// Opt-in local lab only; no beacon, server storage or normal-page overhead.
(()=>{
  const supported=typeof PerformanceObserver!=='undefined'?PerformanceObserver.supportedEntryTypes||[]:[];
  let lcp=null,cls=0,session=0,firstShift=null,lastShift=null,frameP95=null,frameSamples=0,idleFrameP95=null,idleFrameSamples=0,sampling=false,visibilityChanges=0;
  const run=new URLSearchParams(location.search).get('run');
  const interactions=new Map();let eventCount=0,longestTask=0;
  const watch=(type,callback,options={})=>{
    if(!supported.includes(type))return;
    try{new PerformanceObserver(list=>{callback(list.getEntries());reportSoon()}).observe({type,buffered:true,...options})}catch{}
  };
  watch('largest-contentful-paint',entries=>{for(const entry of entries)lcp=entry.startTime});
  watch('layout-shift',entries=>{for(const entry of entries){if(entry.hadRecentInput)continue;const t=entry.startTime;if(firstShift===null||t-lastShift>=1000||t-firstShift>=5000){firstShift=t;session=0}lastShift=t;session+=entry.value;cls=Math.max(cls,session)}});
  watch('event',entries=>{for(const entry of entries){if(!entry.interactionId)continue;eventCount++;const previous=interactions.get(entry.interactionId);if(!previous||entry.duration>previous.duration){interactions.set(entry.interactionId,{duration:entry.duration,event:entry.name,target:entry.target?.id||entry.target?.tagName||'',inputDelay:Math.max(0,entry.processingStart-entry.startTime),processing:Math.max(0,entry.processingEnd-entry.processingStart),presentation:Math.max(0,entry.startTime+entry.duration-entry.processingEnd)})}}},{durationThreshold:16});
  watch('longtask',entries=>{for(const e of entries)longestTask=Math.max(longestTask,e.duration)});
  const round=v=>typeof v==='number'&&Number.isFinite(v)?Math.round(v):null;
  function collect(){
    const nav=performance.getEntriesByType('navigation')[0],paints=performance.getEntriesByType('paint'),resources=performance.getEntriesByType('resource').filter(e=>new URL(e.name).origin===location.origin&&!new URL(e.name).pathname.includes('perf-probe'));
    const images=resources.filter(e=>e.initiatorType==='img'||new URL(e.name).pathname.startsWith('/media/')),unique=new Set(images.map(e=>new URL(e.name).pathname));
    const samples=[...interactions.values()].sort((a,b)=>b.duration-a.duration),count=typeof performance.interactionCount==='number'?performance.interactionCount:samples.length;
    // INP uses the high-percentile interaction per page visit, not each DOM event.
    // The browser's minimum observable event duration is 16 ms; report it as an
    // upper bound rather than inventing an exact value for unobserved fast events.
    const supportedINP=supported.includes('event'),nativeCount=typeof performance.interactionCount==='number';
    const rank=Math.floor(count/50),candidate=samples[rank],inp=supportedINP&&count&&(candidate||nativeCount)?round(candidate?.duration??16):null;
    return {run,viewport:innerWidth+' × '+innerHeight,ttfb:round(nav?.responseStart),fcp:round(paints.find(e=>e.name==='first-contentful-paint')?.startTime),lcp:round(lcp),cls:supported.includes('layout-shift')?Number(cls.toFixed(4)):null,inp,inpUpperBound:inp!==null&&!!count&&!candidate,inpPartial:!nativeCount,interaction:round(samples[0]?.duration),interactions:count,observedInteractions:samples.length,eventCount,slowest:samples.slice(0,5).map(x=>({...x,inputDelay:round(x.inputDelay),processing:round(x.processing),presentation:round(x.presentation)})),longestTask:round(longestTask),frameP95,frameSamples,idleFrameP95,idleFrameSamples,visibility:document.visibilityState,visibilityChanges,resources:resources.length,apiRequests:resources.filter(e=>new URL(e.name).pathname==='/api/store').length,imageRequests:unique.size,imagePaths:[...unique],imageBytes:images.reduce((sum,e)=>sum+(e.encodedBodySize||0),0),transferBytes:(nav?.transferSize||0)+resources.reduce((sum,e)=>sum+(e.transferSize||0),0),loadedImages:[...document.images].filter(i=>i.complete&&i.naturalWidth>0).length,look:document.querySelector('#lookName')?.textContent??'',horizontalOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,route:location.pathname};
  }
  let scheduled=false,previousReport='';
  function report(){
    scheduled=false;const metrics=collect(),json=JSON.stringify(metrics,null,1);if(json===previousReport)return;previousReport=json;
    if(parent!==window)parent.postMessage({type:'atelier-perf',metrics},location.origin);
    else{let el=document.getElementById('perf-local');if(!el&&document.body){el=document.createElement('pre');el.id='perf-local';el.style.cssText='position:fixed;right:6px;bottom:6px;z-index:1000;background:#fff;color:#111;font:10px monospace;padding:7px;width:min(320px,90vw);height:142px;overflow:hidden;contain:strict;white-space:pre-wrap;pointer-events:none';document.body.append(el)}if(el){el.textContent='LCP '+(metrics.lcp??'—')+' ms | CLS '+(metrics.cls??'—')+'\nINP '+(metrics.inpUpperBound?'≤':'')+(metrics.inp??'—')+' ms | '+metrics.interactions+' interaksi\n'+(metrics.slowest[0]?'Input '+metrics.slowest[0].inputDelay+' ms | proses '+metrics.slowest[0].processing+' ms | paint '+metrics.slowest[0].presentation+' ms\n':'')+'Frame p95 '+(metrics.frameP95??'—')+' ms | '+metrics.viewport+'\n'+metrics.look;el.dataset.metrics=json}}
  }
  // Collect after the current input/presentation, not in pointermove or a busy
  // interval that can interfere with the interaction being observed.
  function reportSoon(){if(scheduled)return;scheduled=true;setTimeout(report,160)}
  addEventListener('load',reportSoon,{once:true});
  document.addEventListener('visibilitychange',()=>{visibilityChanges++;reportSoon()});
  const p95=values=>round([...values].sort((a,b)=>a-b)[Math.max(0,Math.ceil(values.length*.95)-1)]);
  // A separate no-input baseline exposes sparse or heavily throttled frames.
  // Never discard or relabel the raw Event Timing result on that basis.
  function baseline(){
    if(document.visibilityState!=='visible')return;
    let previous=0,start=0;const intervals=[];
    const tick=t=>{if(!start)start=t;if(previous)intervals.push(t-previous);previous=t;
      if(t-start<1300)requestAnimationFrame(tick);
      else{idleFrameSamples=intervals.length;idleFrameP95=p95(intervals);reportSoon()}};
    requestAnimationFrame(tick);
  }
  if(document.readyState==='complete')baseline();else addEventListener('load',baseline,{once:true});
  function sampleFrames(e){
    reportSoon();
    if(sampling||!e.target?.closest?.('#stage, #next, #prev, .dot'))return;
    sampling=true;let previous=0,start=0,intervals=[];
    const tick=t=>{if(!start)start=t;if(previous)intervals.push(t-previous);previous=t;if(t-start<1300)requestAnimationFrame(tick);else{sampling=false;frameSamples=intervals.length;frameP95=p95(intervals);reportSoon()}};
    requestAnimationFrame(tick);
  }
  addEventListener('pointerup',sampleFrames,{passive:true});
  addEventListener('keydown',sampleFrames,{passive:true});
  reportSoon();
})();
