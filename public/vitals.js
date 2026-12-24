/* WEB_VITALS_BUNDLE */
// Best-effort real visitor measurement, one compact beacon when the page is
// first hidden. No identifiers, storage, URLs, attribution or polling.
(()=>{
  if(window.top!==window||navigator.webdriver||navigator.globalPrivacyControl||navigator.doNotTrack==='1'||!window.PerformanceObserver)return;
  const params=new URLSearchParams(location.search);
  if(params.has('preview')||params.has('perf')||(!document.prerendering&&document.visibilityState==='hidden'))return;
  const page=document.body?.dataset.page||({ '/':'home','/koleksi':'catalog','/cerita':'about'})[location.pathname]||(location.pathname.startsWith('/produk/')?'product':null);
  if(!page)return;
  // Tablet-sized touch devices count with mobile; window resizing on desktop
  // does not turn a mouse-based computer into a phone.
  const device=navigator.userAgentData?.mobile||(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent))||(navigator.maxTouchPoints>1&&matchMedia('(pointer: coarse)').matches)?'mobile':'desktop';
  let values={},sent=false;
  const record=metric=>{if(!sent&&Number.isFinite(metric.value)&&metric.value>=0)values[metric.name.toLowerCase()]=metric.name==='CLS'?Number(metric.value.toFixed(5)):Math.round(metric.value)};
  try{const options={reportAllChanges:true};webVitals.onLCP(record,options);webVitals.onINP(record,options);webVitals.onCLS(record,options)}catch{return}
  function flush(){
    if(sent||document.prerendering||!Object.keys(values).length)return;
    sent=true;
    const payload=JSON.stringify({v:1,page,device,...values});
    // Non-blocking, first-party request as the user leaves; no persistent
    // cookie or retry. fetch keepalive is a fallback if the queue is full.
    try{if(typeof navigator.sendBeacon==='function'&&navigator.sendBeacon('/api/vitals',payload))return}catch{}
    try{fetch('/api/vitals',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:payload,keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{})}catch{}
  }
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
  addEventListener('pagehide',flush);
  // A BFCache restore is a separate navigation; the official metric library
  // resets its metrics for the restored page. A normal tab switch does not.
  addEventListener('pageshow',event=>{if(event.persisted){values={};sent=false}});
})();
