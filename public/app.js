/* RUNWAY_MATH */
/* ORDER_HELPERS */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const currency=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const money=v=>currency.format(v);
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const testMode=new URLSearchParams(location.search).has('preview')||new URLSearchParams(location.search).get('perf')==='1';
let pendingStorage=false,storageTimer=0;
function flushStorage(){clearTimeout(storageTimer);storageTimer=0;if(!pendingStorage)return;pendingStorage=false;try{localStorage.setItem('sora-cart',JSON.stringify(cart));localStorage.setItem('sora-fav',JSON.stringify(favorites))}catch{}}
function persistCounts(){if(testMode)return;pendingStorage=true;if(storageTimer)return;storageTimer=setTimeout(flushStorage,150)}
addEventListener('pagehide',flushStorage);
let data, cart=read('sora-cart',{}), favorites=read('sora-fav',[]), view=({home:'runway',catalog:'catalog',about:'about',product:'product'})[document.body.dataset.page]||'runway', current=-1, p=0, target=0, dragging=false,startX=0,startTarget=0,moved=0,raf=0,last=0,toastTimer,drawerMode='cart';
const isPreview=new URLSearchParams(location.search).has('preview');
const slugify=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'')||'produk';
const updateText=(el,value)=>{const text=String(value);if(el.textContent!==text)el.textContent=text};
const productPath=p=>'/produk/'+p.id+'/'+(p.seoSlug||slugify(p.name));
const altFor=p=>p.imageAlt?.trim()||p.name;
const modulo=(x,n)=>((x%n)+n)%n;
const reduced=matchMedia('(prefers-reduced-motion: reduce)'), mobile=matchMedia('(max-width:600px)');
function notify(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2500)}
let productById=new Map(),modelEls=[],modelStates=[],snap=null,idleWarm=0,idleWarmType='',warmInFlight=false,firstPaintReady=false,warmQuietUntil=0,activePointer=null,dotEls=[],stageW=0,stageH=0,runwayReady=false,catalogReady=false,stageLeft=0,lookTemplates=[],lookProductTimer=0,lookProductFrame=0,renderedLook=-1,catalogCards=[],filterIndex=new Map();
const stage=$('#stage'),models=$('#models'),dots=$('#dots');
const lookName=$('#lookName'),lookDesc=$('#lookDesc'),lookNumber=$('#lookNumber'),progressBar=$('#progressBar'),lookProducts=$('#lookProducts');
const productsEl=$('#products'),categoryEl=$('#category'),searchEl=$('#search');
function product(id){return productById.get(id)}
function syncFavorites(){for(const b of productsEl.querySelectorAll('[data-fav]')){const on=favorites.includes(b.dataset.fav),value=String(on);if(b.getAttribute('aria-pressed')===value)continue;b.textContent=on?'♥':'♡';b.setAttribute('aria-pressed',value)}}
function refreshCounts(syncFav=true){let sum=0;for(const [k,v] of Object.entries(cart)){const [id,size]=k.split('|');const a=product(id);if(!a||!a.sizes.includes(size)||!Number.isInteger(v)||v<1){delete cart[k];continue}cart[k]=Math.min(v,a.stock);sum+=cart[k]}updateText($('#bagCount'),sum);if(syncFav){favorites=favorites.filter(id=>product(id));updateText($('#favCount'),favorites.length);syncFavorites()}persistCounts()}
function viewPage(name){if(!data)return;view=name;for(const v of ['runway','catalog','about','product'])$('#'+v).hidden=v!==name;$$('.nav').forEach(e=>e.classList.toggle('active',e.dataset.view===name));if(name==='catalog')renderCatalog();if(name==='runway'){if(!runwayReady)prepareRunway(false);measureStage();paint();if(current!==renderedLook)renderLookProducts(current);scheduleIdleWarm()}else stopAnimation();window.scrollTo({top:0,behavior:'instant'})}
function productCard(x,mini=false,index=0){
  return '<article class="'+(mini?'mini':'product-card')+'" '+(mini?'data-look-product':'data-card')+'="'+esc(x.id)+'"><a class="mini-image" href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'" aria-label="Detail '+esc(x.name)+'"><img '+(mini?'width="180" height="180" decoding="async" fetchpriority="low"':(index<2?'loading="eager"':'loading="lazy"')+' decoding="async"')+' src="'+esc(x.image)+'" alt="'+esc(altFor(x))+'"></a>'+
    (mini?'':'<button class="heart" aria-label="Favorit '+esc(x.name)+'" aria-pressed="'+favorites.includes(x.id)+'" data-fav="'+esc(x.id)+'">'+(favorites.includes(x.id)?'♥':'♡')+'</button>')+
    '<h3><a href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'">'+esc(x.name)+'</a></h3><p>'+money(x.price)+' · '+esc(mini?(x.stock?'Tersedia':'Habis'):x.category)+'</p><button class="'+(mini?'textlink':'primary')+'" data-product="'+esc(x.id)+'">'+(mini?'Pilih ukuran':x.stock?'Pilih ukuran':'Lihat detail')+' ↗</button></article>';
}
function stopAnimation(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;dragging=false;activePointer=null;cancelSnap(false);cancelIdleWarm();stage.classList.remove('dragging','is-animating');cancelLookProducts()}
function build(hydrate=false){
  const s=data.settings;productById=new Map(data.products.map(x=>[x.id,x]));
  filterIndex=new Map(data.products.map(x=>[x.id,[x.name,x.category,x.description].join(' ').toLowerCase()]));
  lookTemplates=[];catalogCards=[];renderedLook=-1;if(!hydrate&&$('#detail').open)$('#detail').close();detailTemplates.clear();activeDetailId=null;detailRefs=null;
  if(isPreview)document.title=s.seoTitle?.trim()||[s.brand,s.brandTagline].filter(Boolean).join(' ')+' — Butik Fashion & Runway Interaktif';
  if(!hydrate){const brand=$('#brand');brand.textContent=s.brand;if(s.brandTagline){const small=document.createElement('small');small.className='brand-subline';small.textContent=s.brandTagline;brand.append(small)}$('#footerBrand').textContent=s.brand;$('#footerTagline').textContent=s.brandTagline||'';$('#footerTagline').hidden=!s.brandTagline;$('#contactAddress').textContent=s.contactAddress||'';$('#contactAddress').hidden=!s.contactAddress;const contact=$('#contactWhatsApp');contact.hidden=!s.whatsapp;if(s.whatsapp){contact.href='https://wa.me/'+s.whatsapp;contact.textContent='WhatsApp: +'+s.whatsapp}else contact.removeAttribute('href');$('#season').textContent=s.season;$('#headline').textContent=s.headline;$('#intro').textContent=s.intro;$('#aboutTitle').textContent=s.brand;$('#aboutText').textContent=s.about;categoryEl.innerHTML='<option>Semua</option>'+[...new Set(data.products.map(x=>x.category))].map(c=>'<option>'+esc(c)+'</option>').join('');stopAnimation();models.replaceChildren();runwayReady=false;catalogReady=false;modelEls=[];modelStates=[];dotEls=[];stageW=stageH=0}
  if(document.documentElement.style.getPropertyValue('--accent')!==s.accent)document.documentElement.style.setProperty('--accent',s.accent);
  if(view==='runway')prepareRunway(hydrate);
  if(view==='catalog'){catalogReady=hydrate&&productsEl.querySelectorAll('[data-card]').length===data.products.length;renderCatalog()}
  refreshCounts();
}
function loadModel(index,high=false){
  const state=modelStates[index];if(!state)return;
  if(!state.requested){state.requested=true;state.high=high;state.img.fetchPriority=high?'high':'low';state.img.src=data.looks[index].image}
  else if(high&&!state.high){state.high=true;state.img.fetchPriority='high'}
}
function warmNear(value,radius=1.05){
  for(let i=0;i<modelStates.length;i++){const d=Math.abs(runwayDistance(i,value,modelStates.length));if(d<=radius)loadModel(i,d<.51)}
}
function cancelIdleWarm(){
  if(!idleWarm)return;
  if(idleWarmType==='idle')cancelIdleCallback(idleWarm);else clearTimeout(idleWarm);
  idleWarm=0;idleWarmType='';
}
function warmDelay(){
  return runwayWarmDelay({pagePainted:firstPaintReady,visible:document.visibilityState==='visible',
    busy:dragging||!!raf||!!snap,inFlight:warmInFlight,saveData:navigator.connection?.saveData,
    effectiveType:navigator.connection?.effectiveType,now:performance.now(),quietUntil:warmQuietUntil});
}
function scheduleIdleWarm(){
  if(idleWarm||!mobile.matches||view!=='runway'||!runwayReady)return;
  const delay=warmDelay();
  if(delay===null)return;
  const center=modelStates[modulo(Math.round(p),modelStates.length)];
  if(!center?.ready)return;
  const next=modelStates.map((state,i)=>({state,i,d:Math.abs(runwayDistance(i,p,modelStates.length))}))
    .filter(x=>x.d<=2.05&&!x.state.decoding).sort((a,b)=>a.d-b.d)[0];
  if(!next)return;
  if(delay>0){idleWarmType='timer';idleWarm=setTimeout(()=>{idleWarm=0;idleWarmType='';scheduleIdleWarm()},delay);return}
  const run=deadline=>{
    idleWarm=0;idleWarmType='';
    if(!runwayReady||view!=='runway'||!mobile.matches||warmDelay()!==0)return;
    // An idle callback with almost no remaining budget must not start a decode.
    if(deadline&&deadline.timeRemaining()<8){warmQuietUntil=performance.now()+100;scheduleIdleWarm();return}
    const {state,i}=next;if(modelStates[i]!==state)return;
    state.decoding=true;warmInFlight=true;loadModel(i);
    // At most one decode promise in flight, even if other model loads finish.
    const done=()=>{warmInFlight=false;scheduleIdleWarm()};
    if(typeof state.img.decode==='function'){try{state.img.decode().then(done,done)}catch{done()}}else done();
  };
  if(typeof requestIdleCallback==='function'){idleWarmType='idle';idleWarm=requestIdleCallback(run)}
  else{idleWarmType='timer';idleWarm=setTimeout(run,250)}
}
// Wait until the initial page load and a presentation opportunity have passed;
// the first three visible runway models still load normally and on demand.
function afterInitialPaint(){
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    firstPaintReady=true;warmQuietUntil=performance.now()+500;scheduleIdleWarm();
  }));
}
if(document.readyState==='complete')afterInitialPaint();else addEventListener('load',afterInitialPaint,{once:true});
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState!=='visible')cancelIdleWarm();
  else{warmQuietUntil=Math.max(warmQuietUntil,performance.now()+250);scheduleIdleWarm()}
});
function prepareRunway(hydrate){
  if(runwayReady)return;
  const existing=new Map(hydrate?[...models.querySelectorAll('[data-model]')].map(el=>[Number(el.dataset.model),el]):[]);
  const fragment=document.createDocumentFragment();
  modelStates=data.looks.map((l,i)=>{
    let el=existing.get(i);
    if(!el){el=document.createElement('div');el.className='model';el.dataset.model=i;el.dataset.visible='false';el.setAttribute('aria-hidden','true');const img=document.createElement('img');img.draggable=false;img.alt=l.imageAlt?.trim()||l.name;img.decoding='async';el.append(img);fragment.append(el)}
    const img=el.firstElementChild;
    const state={el,img,ratio:img.naturalWidth&&img.naturalHeight?img.naturalWidth/img.naturalHeight:.5,ready:img.complete&&img.naturalWidth>0,requested:img.hasAttribute('src'),high:img.fetchPriority==='high',visible:null,hidden:null,styles:Object.create(null),decoding:false};
    img.addEventListener('load',()=>{
      if(modelStates[i]!==state)return;
      state.ratio=img.naturalWidth/img.naturalHeight||.5;state.ready=img.naturalWidth>0;
      if(runwayReady&&!raf&&!snap&&view==='runway')paint();
      if(!raf&&!dragging)scheduleIdleWarm();
    },{passive:true});
    return state;
  });
  modelEls=modelStates.map(state=>state.el);
  models.append(fragment);
  if(!hydrate||dots.children.length!==data.looks.length)dots.innerHTML=data.looks.map((l,i)=>'<button class="dot" data-look="'+i+'" aria-label="Lihat '+esc(l.name)+'">'+String(i+1).padStart(2,'0')+'</button>').join('');
  dotEls=[...dots.children];current=hydrate&&lookProducts.querySelector('[data-look-product]')?0:-1;renderedLook=current;
  runwayReady=true;
  // The server-rendered pose is already available. ResizeObserver delivers the
  // actual content box before paint; avoid a forced synchronous layout while
  // hydrating it. Preview rebuilds may reuse an unchanged observed box.
  if(!hydrate)measureStage();
  warmNear(p);paint();scheduleIdleWarm();
}
function measureStage(width=stage.clientWidth,height=stage.clientHeight){
  if(!width||!height||!runwayReady||width===stageW&&height===stageH)return;
  if(snap)cancelSnap(true);
  stageW=width;stageH=height;
  for(const el of modelEls){
    el.classList.remove('ssr-model','initial-model');
    el.style.width=height*.83*.58+'px';
    el.style.height=height*.83+'px';
  }
}
function setStyle(state,key,value){if(state.styles[key]!==value){state.styles[key]=value;state.el.style[key]=value}}
function setVisible(state,visible){if(state.visible!==visible){state.visible=visible;state.el.dataset.visible=String(visible)}}
function setHidden(state,hidden){if(state.hidden!==hidden){state.hidden=hidden;state.el.setAttribute('aria-hidden',String(hidden))}}
function syncProgress(){const idx=modulo(Math.round(p),modelStates.length);if(idx!==current)syncLook(idx,current<0)}
// Defer product-card parsing and image discovery until the frame containing
// the new runway pose and selected-look label has been presented.
function cancelLookProducts(){if(lookProductFrame)cancelAnimationFrame(lookProductFrame);clearTimeout(lookProductTimer);lookProductFrame=lookProductTimer=0}
function renderLookProducts(index){if(index===renderedLook||index<0||!data?.looks[index])return;const look=data.looks[index];let template=lookTemplates[index];if(!template){template=document.createElement('template');template.innerHTML=look.products.map(product).filter(Boolean).map(x=>productCard(x,true)).join('');lookTemplates[index]=template}lookProducts.replaceChildren(template.content.cloneNode(true));renderedLook=index}
function scheduleLookProducts(index){cancelLookProducts();if(index===renderedLook)return;lookProductFrame=requestAnimationFrame(()=>{lookProductFrame=0;lookProductTimer=setTimeout(()=>{lookProductTimer=0;if(view==='runway'&&current===index)renderLookProducts(index)},0)})}
function syncLook(index,immediate=false){
  const previous=current;current=index;const look=data.looks[index];lookName.textContent=look.name;lookDesc.textContent=look.description;lookNumber.textContent=String(index+1).padStart(2,'0')+' / '+String(data.looks.length).padStart(2,'0');progressBar.style.width=((index+1)/data.looks.length*100)+'%';
  if(previous>=0&&dotEls[previous]){dotEls[previous].classList.remove('on');dotEls[previous].setAttribute('aria-current','false')}
  if(dotEls[index]){dotEls[index].classList.add('on');dotEls[index].setAttribute('aria-current','true')}
  if(immediate){cancelLookProducts();renderLookProducts(index)}else scheduleLookProducts(index)
}
function paint(){
  if(!runwayReady||view!=='runway'||!stageW||!stageH)return;
  const n=modelStates.length,quantize=mobile.matches&&dragging;
  for(let i=0;i<n;i++){
    const state=modelStates[i],projection=runwayProjection(runwayDistance(i,p,n));
    const visible=projection.opacity>0;
    setHidden(state,projection.abs>.51);
    setVisible(state,visible);
    if(!visible){setStyle(state,'opacity','0');continue}
    loadModel(i,projection.abs<.51);
    const pose={projection,transform:runwayTransform(projection,stageW,stageH,state.ratio),screenBlur:projection.abs*projection.abs*data.settings.blur};
    const frame=runwayFrame(pose,quantize);
    setStyle(state,'transform',frame.transform);setStyle(state,'opacity',frame.opacity);setStyle(state,'filter',frame.filter==='blur(0.00px)'?'none':frame.filter);setStyle(state,'zIndex',String(projection.z));
  }
  syncProgress();
}
function snapElapsed(active){
  const time=active.animations[0]?.currentTime;
  if(performance.now()-active.started>active.motion.duration+350)return active.motion.duration;
  return typeof time==='number'?Math.max(0,Math.min(active.motion.duration,time)):0;
}
function cancelSnap(commit){
  if(!snap)return;
  const active=snap;snap=null;
  if(commit){p=runwayProgressAt(active.motion,snapElapsed(active));paint()}
  for(const animation of active.animations)animation.cancel();
  stage.removeAttribute('data-motion-engine');
}
function startSnap(){
  // Only the phone layout with a short path, enough looks for invisible
  // wrap-around, decoded assets and WAAPI available. Other browsers keep
  // the original rAF renderer rather than risking a blank or jumping model.
  if(!mobile.matches||reduced.matches||dragging||modelStates.length<4||typeof Element.prototype.animate!=='function'||Math.abs(target-p)>2.7||Math.abs(target-p)<.001||Math.abs(target-Math.round(target))>1e-6)return false;
  const count=modelStates.length,participants=runwayParticipants(p,target,count);
  for(const i of participants)loadModel(i,Math.abs(runwayDistance(i,target,count))<.51);
  if(participants.some(i=>!modelStates[i].ready))return false;
  const currentMotion=runwayMotion(p,target,data.settings.speed),fit=participants.map(i=>runwayFitBreakpoint(stageW,stageH,modelStates[i].ratio)).filter(x=>x!==null),samples=runwayMotionSamples(currentMotion,[...new Set(fit)]);
  const animations=[],tracks=participants.map(i=>({i,frames:samples.map(({offset,progress})=>({offset,...runwayFrame(runwayPose(i,progress,count,stageW,stageH,modelStates[i].ratio,data.settings.blur))}))}));
  try{
    for(const {i,frames} of tracks){
      const state=modelStates[i];setVisible(state,true);
      // Transform, opacity and filter animate independently from z-order,
      // allowing the compositor to interpolate them between rendered frames.
      animations.push(state.el.animate(frames,{duration:currentMotion.duration,fill:'both',easing:'linear'}));
    }
  }catch{for(const animation of animations)animation.cancel();paint();return false}
  if(!animations.length)return false;
  snap={motion:currentMotion,animations,participants,started:performance.now()};stage.dataset.motionEngine='keyframes';stage.dataset.keyframeSnaps=String((Number(stage.dataset.keyframeSnaps)||0)+1);
  return true;
}
function syncSnap(){
  const elapsed=snapElapsed(snap);p=runwayProgressAt(snap.motion,elapsed);
  for(const i of snap.participants){const state=modelStates[i],g=runwayProjection(runwayDistance(i,p,modelStates.length));setHidden(state,g.abs>.51);setStyle(state,'zIndex',String(g.z))}
  syncProgress();
  if(elapsed>=snap.motion.duration){p=target;cancelSnap(false);paint();return false}
  return true;
}
function settleDone(){
  raf=0;last=0;stage.classList.remove('is-animating');
  if(!dragging&&Math.abs(p)>data.looks.length*10){target=p=modulo(p,data.looks.length);paint()}
  if(!dragging){warmQuietUntil=Math.max(warmQuietUntil,performance.now()+250);scheduleIdleWarm()}
}
function tick(t){
  if(!data||view!=='runway'||!runwayReady){stopAnimation();return}
  if(snap){if(syncSnap())raf=requestAnimationFrame(tick);else settleDone();return}
  if(!dragging&&startSnap()){raf=requestAnimationFrame(tick);return}
  const dt=last?Math.min(250,t-last):16;last=t;
  // A touch gesture follows the finger directly once per display frame.
  // Release still uses the original CMS-controlled exponential easing.
  p=reduced.matches||mobile.matches&&dragging?target:p+(target-p)*(1-Math.exp(-dt*data.settings.speed/1000));
  if(Math.abs(p-target)<.001)p=target;
  paint();
  if(p!==target)raf=requestAnimationFrame(tick);else settleDone();
}
function animate(){
  if(!data||view!=='runway'||!runwayReady)return;
  if(!stageW||!stageH)measureStage();
  cancelIdleWarm();
  if(snap&&(dragging||target!==snap.motion.to))cancelSnap(true);
  if(!raf){last=0;stage.classList.add('is-animating');raf=requestAnimationFrame(tick)}
}
function step(dir){if(!data||!runwayReady)return;target=Math.round(target)+dir;animate()}
function goto(i){if(!data||!runwayReady)return;const n=data.looks.length;target=Math.round(target)+modulo(i-Math.round(target)+n/2,n)-n/2;animate()}
stage.addEventListener('pointerdown',e=>{
  if(!data||!runwayReady||e.button!==0||activePointer!==null)return;
  if(!stageW||!stageH)measureStage();
  stageLeft=stage.getBoundingClientRect().left;
  if(mobile.matches){cancelSnap(true);target=p}
  activePointer=e.pointerId;dragging=true;startX=e.clientX;startTarget=target;moved=0;cancelIdleWarm();stage.setPointerCapture(e.pointerId);stage.classList.add('dragging');
});
stage.addEventListener('pointermove',e=>{if(!dragging||e.pointerId!==activePointer)return;let dx=e.clientX-startX;moved=Math.max(moved,Math.abs(dx));target=startTarget-dx/Math.max(100,stageW*.29);animate()},{passive:true});
function end(e){
  if(!dragging||e.pointerId!==activePointer)return;
  dragging=false;activePointer=null;stage.classList.remove('dragging');
  if(moved<8&&e.type==='pointerup'){let x=(e.clientX-stageLeft)/stageW;if(x<.32)step(-1);else if(x>.68)step(1);else target=Math.round(target)}
  else target=Math.round(target);
  animate();
}
stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);stage.addEventListener('lostpointercapture',end);
let wheel;stage.addEventListener('wheel',e=>{if(view!=='runway'||!runwayReady)return;e.preventDefault();target+=Math.max(-100,Math.min(100,e.deltaY||e.deltaX))/260;animate();clearTimeout(wheel);wheel=setTimeout(()=>{target=Math.round(target);animate()},140)},{passive:false});
stage.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();step(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)}});
new ResizeObserver(entries=>{if(!runwayReady)return;const rect=entries[0].contentRect;measureStage(rect.width,rect.height);if(!raf&&!snap)paint()}).observe(stage);
reduced.addEventListener?.('change',()=>{if(snap)cancelSnap(true);if(runwayReady&&view==='runway')animate()});
mobile.addEventListener?.('change',()=>{if(snap)cancelSnap(true);if(runwayReady&&view==='runway'){animate();if(mobile.matches)scheduleIdleWarm()}});
function renderCatalog(){
  if(!data)return;
  if(!catalogReady){productsEl.innerHTML=data.products.map((x,i)=>productCard(x,false,i)).join('')+'<p id="noProducts" hidden>Tidak ada produk yang sesuai.</p>';catalogReady=true;catalogCards=[]}if(!catalogCards.length)catalogCards=[...productsEl.querySelectorAll('[data-card]')];
  let empty=productsEl.querySelector('#noProducts');if(!empty){empty=document.createElement('p');empty.id='noProducts';empty.textContent='Tidak ada produk yang sesuai.';productsEl.append(empty)}
  const q=searchEl.value.toLowerCase().trim(),cat=categoryEl.value;let count=0;
  for(const card of catalogCards){const x=product(card.dataset.card),show=!!(x&&(cat==='Semua'||x.category===cat)&&filterIndex.get(x.id).includes(q));if(card.hidden===show)card.hidden=!show;if(show)count++}
  empty.hidden=count>0;syncFavorites();
}
const detailTemplates=new Map();let activeDetailId=null,detailRefs=null;
function productDetailTemplate(x){
  let template=detailTemplates.get(x.id);
  if(template)return template;
  const wa=!!data.settings.whatsapp;template=document.createElement('template');
  template.innerHTML='<div class="detail-grid"><img decoding="async" src="'+esc(x.image)+'" alt="'+esc(altFor(x))+'"><div class="detail-info"><p class="eyebrow">'+esc(x.category)+'</p><h2>'+esc(x.name)+'</h2><strong>'+money(x.price)+'</strong><p>'+esc(x.description)+'</p><p>Stok: '+x.stock+(x.color?' · Warna: '+esc(x.color):'')+'</p><div class="order-options"><div><label for="size">Ukuran</label><select id="size">'+x.sizes.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></div><div><label for="detailQuantity">Jumlah</label><div class="order-qty"><button type="button" data-order-delta="-1" aria-label="Kurangi jumlah" disabled>−</button><input id="detailQuantity" type="number" inputmode="numeric" value="1" min="1" max="'+Math.max(1,x.stock)+'"'+(!x.stock?' disabled':'')+'><button type="button" data-order-delta="1" aria-label="Tambah jumlah"'+(x.stock<=1?' disabled':'')+'>+</button></div></div></div><div class="order-subtotal"><span>Subtotal produk</span><strong id="detailSubtotal">'+(x.stock?money(x.price):'—')+'</strong></div><div class="order-actions"><button class="primary" data-buy="'+esc(x.id)+'" '+(!x.stock?'disabled':'')+'>'+(!x.stock?'Stok habis':wa?'Pesan via WhatsApp':'Salin rincian pesanan')+' <span>↗</span></button><button class="secondary-order" data-add="'+esc(x.id)+'" '+(!x.stock?'disabled':'')+'>Tambahkan ke tas +</button></div><p class="order-note">'+(wa?'Pesan langsung ke butik. Stok dan ongkir dikonfirmasi melalui WhatsApp.':'WhatsApp butik belum tersedia. Anda dapat menyalin rincian produk atau menyimpannya di tas.')+'</p><button class="textlink" data-fav="'+esc(x.id)+'">'+(favorites.includes(x.id)?'Hapus dari favorit':'Simpan ke favorit')+'</button></div></div>';
  if(detailTemplates.size>=8)detailTemplates.delete(detailTemplates.keys().next().value);
  detailTemplates.set(x.id,template);return template;
}
function showProduct(id){
  const x=product(id);if(!x)return;const d=$('#detail');
  if(activeDetailId!==id||!detailRefs){
    $('#detailBody').replaceChildren(productDetailTemplate(x).content.cloneNode(true));
    detailRefs={size:$('#size'),quantity:$('#detailQuantity'),subtotal:$('#detailSubtotal'),buy:$('#detail [data-buy]'),add:$('#detail [data-add]'),minus:$('#detail [data-order-delta="-1"]'),plus:$('#detail [data-order-delta="1"]'),fav:$('#detail [data-fav]')};
    const qty=detailRefs.quantity;
    qty.addEventListener('input',()=>updateOrderSubtotal(x));
    qty.addEventListener('change',()=>{qty.value=String(Math.min(Math.max(1,Math.trunc(Number(qty.value)||1)),Math.max(1,x.stock)));updateOrderSubtotal(x)});
    activeDetailId=id;
  }else{
    // Keep the same image and form nodes for a repeat view, but preserve the
    // original default size/quantity when the customer reopens the product.
    detailRefs.size.selectedIndex=0;detailRefs.quantity.value='1';updateOrderSubtotal(x);
  }
  updateText(detailRefs.fav,favorites.includes(id)?'Hapus dari favorit':'Simpan ke favorit');
  if(!d.open)d.showModal();
}
function setDisabled(el,disabled){if(el.disabled!==disabled)el.disabled=disabled}
function updateOrderSubtotal(x){
  const refs=detailRefs;if(!refs)return;
  const qty=orderQuantity(refs.quantity.value,x.stock);
  updateText(refs.subtotal,qty?money(qty*x.price):'—');
  setDisabled(refs.buy,!qty);setDisabled(refs.add,!qty);setDisabled(refs.minus,!qty||qty<=1);setDisabled(refs.plus,!qty||qty>=x.stock);
}
function orderItem(id,size,quantity){const x=product(id);if(!x||!x.sizes.includes(size)||!orderQuantity(quantity,x.stock))return null;return {id,name:x.name,price:x.price,size,quantity}}
async function sendOrder(items){if(!items.length)return;const msg=orderMessage([data.settings.brand,data.settings.brandTagline].filter(Boolean).join(' '),items,money),link=orderLink(data.settings.whatsapp,msg);if(link){if(testMode){notify('Preview pesanan WhatsApp siap');return}window.open(link,'_blank','noopener,noreferrer');return}try{await navigator.clipboard.writeText(msg);notify('Rincian pesanan disalin')}catch{notify('Tidak dapat menyalin pesanan. Coba lagi.')}}
function buyNow(id){const item=orderItem(id,$('#size').value,Number($('#detailQuantity').value));if(!item){notify('Pilih ukuran dan jumlah yang tersedia');return}sendOrder([item])}
function add(id,size,quantity=1){const item=orderItem(id,size,quantity);if(!item){notify('Pilih ukuran dan jumlah yang tersedia');return}const x=product(id),total=Object.entries(cart).filter(([k])=>k.startsWith(id+'|')).reduce((a,[,v])=>a+v,0);if(total+quantity>x.stock){notify('Jumlah melebihi stok tersedia');return}const key=id+'|'+size;cart[key]=(cart[key]||0)+quantity;refreshCounts(false);notify('Ditambahkan ke tas');$('#detail').close();openDrawer('cart')}
function toggleFav(id){favorites=favorites.includes(id)?favorites.filter(v=>v!==id):[...favorites,id];refreshCounts();if($('#detail').open){const button=$('#detail [data-fav]');if(button?.dataset.fav===id)button.textContent=favorites.includes(id)?'Hapus dari favorit':'Simpan ke favorit'}if($('#drawer').open)renderDrawer();notify(favorites.includes(id)?'Disimpan ke favorit':'Dihapus dari favorit')}
let drawerRows=new Map();
function renderDrawer(){drawerRows.clear();let body=$('#drawerBody'),bottom=$('#drawerBottom');updateText($('#drawerTitle'),drawerMode==='fav'?'Favorit':'Tas belanja');if(drawerMode==='fav'){body.innerHTML=favorites.length?favorites.map(id=>{let x=product(id);return '<div class="cart-row"><img decoding="async" src="'+esc(x.image)+'" alt=""><div><h3><a href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'">'+esc(x.name)+'</a></h3><p>'+money(x.price)+'</p><button class="textlink" data-product="'+id+'">Detail</button></div><button data-fav="'+id+'" aria-label="Hapus favorit">×</button></div>'}).join(''):'<p>Belum ada favorit.</p>';bottom.innerHTML='';return}let total=0;body.innerHTML=Object.entries(cart).filter(([,q])=>q>0).map(([k,q])=>{const [id,size]=k.split('|'),x=product(id);total+=q*x.price;return '<div class="cart-row" data-cart-key="'+esc(k)+'"><img decoding="async" src="'+esc(x.image)+'" alt=""><div><h3><a href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'">'+esc(x.name)+'</a></h3><p>'+esc(size)+' · '+money(x.price)+'</p><div class="qty"><button data-qty="'+esc(k)+'" data-delta="-1" aria-label="Kurangi">−</button><span data-cart-quantity>'+q+'</span><button data-qty="'+esc(k)+'" data-delta="1" aria-label="Tambah">+</button></div></div><button data-remove="'+esc(k)+'" aria-label="Hapus">×</button></div>'}).join('')||'<p>Tas Anda masih kosong.</p>';bottom.innerHTML=total?'<div class="cart-total"><span>Subtotal</span><strong>'+money(total)+'</strong></div><button class="primary" id="checkout">'+(data.settings.whatsapp?'Pesan semua via WhatsApp ↗':'Salin rincian pesanan')+'</button><p class="drawer-note">'+(data.settings.whatsapp?'Stok dan ongkir dikonfirmasi oleh butik melalui WhatsApp.':'WhatsApp butik belum tersedia. Salin rincian pesanan untuk menyimpannya.')+'</p>':'';for(const row of body.querySelectorAll('[data-cart-key]'))drawerRows.set(row.dataset.cartKey,row)}

// Quantity changes need only a number and subtotal update. Keep focus,
// cached images and all unchanged cart rows in place.
function syncCartRow(key){
  const row=drawerRows.get(key),qty=cart[key]||0;
  const subtotal=$('#drawerBottom .cart-total strong');
  if(drawerMode!=='cart'||!row||!subtotal){renderDrawer();return}
  if(qty)updateText(row.querySelector('[data-cart-quantity]'),qty);
  else{
    const restore=row.contains(document.activeElement);
    row.remove();drawerRows.delete(key);
    if(!drawerRows.size){renderDrawer();if(restore)$('#closeDrawer').focus();return}
    if(restore)$('#drawerBody button')?.focus();
  }
  const total=Object.entries(cart).reduce((sum,[k,q])=>sum+q*product(k.split('|')[0]).price,0);
  if(total)updateText(subtotal,money(total));else renderDrawer();
}
function openDrawer(mode){drawerMode=mode;renderDrawer();if(!$('#drawer').open)$('#drawer').showModal()}
function checkout(){const items=Object.entries(cart).filter(([,q])=>q>0).map(([k,q])=>{const [id,size]=k.split('|');return orderItem(id,size,q)}).filter(Boolean);if(items.length)sendOrder(items)}
document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&data&&isPreview){if(a.dataset.view){e.preventDefault();viewPage(a.dataset.view);return}if(a.dataset.productLink){e.preventDefault();showProduct(a.dataset.productLink);return}if(a.id==='brand'){e.preventDefault();viewPage('runway');return}}let b=e.target.closest('button');if(!b||!data)return;const ds=b.dataset;if(ds.view)viewPage(ds.view);if(ds.look!==undefined)goto(+ds.look);if(ds.product){if($('#drawer').open)$('#drawer').close();showProduct(ds.product)}if(ds.fav)toggleFav(ds.fav);if(ds.buy)buyNow(ds.buy);if(ds.orderDelta!==undefined){const input=$('#detailQuantity'),x=product($('#detail [data-buy]').dataset.buy);input.value=String(Math.min(x.stock,Math.max(1,(Number(input.value)||1)+Number(ds.orderDelta))));updateOrderSubtotal(x)}if(ds.add)add(ds.add,$('#size').value,Number($('#detailQuantity').value));if(ds.qty){let [id,sz]=ds.qty.split('|');if(+ds.delta>0){let x=product(id),sum=Object.entries(cart).filter(([k])=>k.startsWith(id+'|')).reduce((a,[,v])=>a+v,0);if(sum>=x.stock){notify('Stok tersisa terbatas');return}}cart[ds.qty]=Math.max(0,(cart[ds.qty]||0)+Number(ds.delta));if(!cart[ds.qty])delete cart[ds.qty];refreshCounts(false);syncCartRow(ds.qty)}if(ds.remove){delete cart[ds.remove];refreshCounts(false);syncCartRow(ds.remove)}if(b.id==='checkout')checkout()});
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);$('#shopLook').onclick=()=>{if(!data||current<0)return;let ids=data.looks[current].products;if(ids.length===1)showProduct(ids[0]);else{cancelLookProducts();renderLookProducts(current);$('#lookProducts').scrollIntoView({behavior:'smooth'})}};$('#bagOpen').onclick=()=>data&&openDrawer('cart');$('#favOpen').onclick=()=>data&&openDrawer('fav');$('#closeDrawer').onclick=()=>$('#drawer').close();$('.close-detail').onclick=()=>$('#detail').close();$('#search').oninput=renderCatalog;$('#category').onchange=renderCatalog;
try{
  const embedded=$('#store-data');
  if(embedded){data=JSON.parse(embedded.textContent);build(true)}
  else{const r=await fetch('/api/store',{cache:'no-store'});if(!r.ok)throw Error('API');data=(await r.json()).data;build(false)}
}catch(e){notify('Katalog belum dapat dimuat. Coba refresh halaman.');console.error(e)}
if(isPreview&&parent!==window)addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent||e.data?.type!=='atelier-preview')return;const next=e.data.data;if(!next?.looks?.length||!next?.products?.length)return;data=next;current=-1;p=target=0;build(false)});
