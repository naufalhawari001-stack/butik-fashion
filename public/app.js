/* RUNWAY_MATH */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const currency=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const money=v=>currency.format(v);
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const write=(k,v)=>{if(new URLSearchParams(location.search).has('preview')||new URLSearchParams(location.search).get('perf')==='1')return;try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let data, cart=read('sora-cart',{}), favorites=read('sora-fav',[]), view=({home:'runway',catalog:'catalog',about:'about',product:'product'})[document.body.dataset.page]||'runway', current=-1, p=0, target=0, dragging=false,startX=0,startTarget=0,moved=0,raf=0,last=0,toastTimer,drawerMode='cart';
const isPreview=new URLSearchParams(location.search).has('preview');
const slugify=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'')||'produk';
const productPath=p=>'/produk/'+p.id+'/'+(p.seoSlug||slugify(p.name));
const altFor=p=>p.imageAlt?.trim()||p.name;
const modulo=(x,n)=>((x%n)+n)%n;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function notify(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2500)}
let productById=new Map(),modelEls=[],dotEls=[],stageW=0,stageH=0,runwayReady=false,catalogReady=false,stageLeft=0;
const stage=$('#stage'),models=$('#models'),dots=$('#dots');
const lookName=$('#lookName'),lookDesc=$('#lookDesc'),lookNumber=$('#lookNumber'),progressBar=$('#progressBar'),lookProducts=$('#lookProducts');
const productsEl=$('#products'),categoryEl=$('#category'),searchEl=$('#search');
function product(id){return productById.get(id)}
function syncFavorites(){for(const b of productsEl.querySelectorAll('[data-fav]')){const on=favorites.includes(b.dataset.fav);b.textContent=on?'♥':'♡';b.setAttribute('aria-pressed',String(on))}}
function refreshCounts(){let sum=0;for(const [k,v] of Object.entries(cart)){const [id,size]=k.split('|');const a=product(id);if(!a||!a.sizes.includes(size)||!Number.isInteger(v)||v<1){delete cart[k];continue}cart[k]=Math.min(v,a.stock);sum+=cart[k]}$('#bagCount').textContent=sum;favorites=favorites.filter(id=>product(id));$('#favCount').textContent=favorites.length;write('sora-cart',cart);write('sora-fav',favorites);syncFavorites()}
function viewPage(name){if(!data)return;view=name;for(const v of ['runway','catalog','about','product'])$('#'+v).hidden=v!==name;$$('.nav').forEach(e=>e.classList.toggle('active',e.dataset.view===name));if(name==='catalog')renderCatalog();if(name==='runway'){if(!runwayReady)prepareRunway(false);measureStage();paint()}else stopAnimation();window.scrollTo({top:0,behavior:'instant'})}
function productCard(x,mini=false,index=0){
  return '<article class="'+(mini?'mini':'product-card')+'" '+(mini?'data-look-product':'data-card')+'="'+esc(x.id)+'"><a class="mini-image" href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'" aria-label="Detail '+esc(x.name)+'"><img '+(mini?'width="180" height="180" decoding="async" fetchpriority="low"':(index<2?'loading="eager"':'loading="lazy"')+' decoding="async"')+' src="'+esc(x.image)+'" alt="'+esc(altFor(x))+'"></a>'+
    (mini?'':'<button class="heart" aria-label="Favorit '+esc(x.name)+'" aria-pressed="'+favorites.includes(x.id)+'" data-fav="'+esc(x.id)+'">'+(favorites.includes(x.id)?'♥':'♡')+'</button>')+
    '<h3><a href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'">'+esc(x.name)+'</a></h3><p>'+money(x.price)+' · '+esc(mini?(x.stock?'Tersedia':'Habis'):x.category)+'</p><button class="'+(mini?'textlink':'primary')+'" data-product="'+esc(x.id)+'">'+(mini?'Pilih ukuran':x.stock?'Pilih ukuran':'Lihat detail')+' ↗</button></article>';
}
function stopAnimation(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;dragging=false;stage.classList.remove('dragging','is-animating')}
function build(hydrate=false){
  const s=data.settings;productById=new Map(data.products.map(x=>[x.id,x]));
  if(isPreview)document.title=s.seoTitle?.trim()||s.brand+' — Butik Fashion & Runway Interaktif';
  if(!hydrate){$('#brand').textContent=s.brand;$('#footerBrand').textContent=s.brand;$('#season').textContent=s.season;$('#headline').textContent=s.headline;$('#intro').textContent=s.intro;$('#aboutTitle').textContent=s.brand;$('#aboutText').textContent=s.about;categoryEl.innerHTML='<option>Semua</option>'+[...new Set(data.products.map(x=>x.category))].map(c=>'<option>'+esc(c)+'</option>').join('');stopAnimation();models.replaceChildren();runwayReady=false;catalogReady=false;modelEls=[];dotEls=[];stageW=stageH=0}
  document.documentElement.style.setProperty('--accent',s.accent);
  if(view==='runway')prepareRunway(hydrate);
  if(view==='catalog'){catalogReady=hydrate&&productsEl.querySelectorAll('[data-card]').length===data.products.length;renderCatalog()}
  refreshCounts();
}
function loadModel(index,high=false){
  const el=modelEls[index];if(!el)return;
  const img=el.firstElementChild;
  if(!img.hasAttribute('src')){img.fetchPriority=high?'high':'low';img.src=data.looks[index].image}else if(high&&img.fetchPriority!=='high')img.fetchPriority='high';
}
function warmNear(value,radius=1.05){
  for(let i=0;i<modelEls.length;i++){const d=Math.abs(runwayDistance(i,value,modelEls.length));if(d<=radius)loadModel(i,d<.51)}
}
function prepareRunway(hydrate){
  if(runwayReady)return;
  const existing=new Map(hydrate?[...models.querySelectorAll('[data-model]')].map(el=>[Number(el.dataset.model),el]):[]);
  const fragment=document.createDocumentFragment();
  modelEls=data.looks.map((l,i)=>{
    let el=existing.get(i);
    if(!el){el=document.createElement('div');el.className='model';el.dataset.model=i;el.dataset.visible='false';el.setAttribute('aria-hidden','true');const img=document.createElement('img');img.draggable=false;img.alt=l.imageAlt?.trim()||l.name;img.decoding='async';el.append(img);fragment.append(el)}
    const img=el.firstElementChild;
    img.addEventListener('load',()=>{if(runwayReady&&!raf&&view==='runway')paint()},{passive:true});
    return el;
  });
  models.append(fragment);
  if(!hydrate||dots.children.length!==data.looks.length)dots.innerHTML=data.looks.map((l,i)=>'<button class="dot" data-look="'+i+'" aria-label="Lihat '+esc(l.name)+'">'+String(i+1).padStart(2,'0')+'</button>').join('');
  dotEls=[...dots.children];current=hydrate&&lookProducts.querySelector('[data-look-product]')?0:-1;
  runwayReady=true;measureStage();warmNear(p);paint();
}
function measureStage(width=stage.clientWidth,height=stage.clientHeight){
  if(!width||!height||!runwayReady||width===stageW&&height===stageH)return;
  stageW=width;stageH=height;
  for(const el of modelEls){
    el.classList.remove('ssr-model','initial-model');
    el.style.width=height*.83*.58+'px';
    el.style.height=height*.83+'px';
  }
}
function setStyle(el,key,value){if(el.style[key]!==value)el.style[key]=value}
function paint(){
  if(!runwayReady||view!=='runway'||!stageW||!stageH)return;
  const n=data.looks.length;
  for(let i=0;i<n;i++){
    const el=modelEls[i],geometry=runwayProjection(runwayDistance(i,p,n));
    const visible=geometry.opacity>0,hidden=geometry.abs>.51;
    if(el.getAttribute('aria-hidden')!==String(hidden))el.setAttribute('aria-hidden',String(hidden));
    if(!visible){if(el.dataset.visible!=='false'){el.dataset.visible='false';setStyle(el,'opacity','0')}continue}
    loadModel(i,geometry.abs<.51);if(el.dataset.visible!=='true')el.dataset.visible='true';
    const img=el.firstElementChild,ratio=img.naturalWidth&&img.naturalHeight?img.naturalWidth/img.naturalHeight:.5;
    const t=runwayTransform(geometry,stageW,stageH,ratio);
    setStyle(el,'transform','translate3d('+t.x.toFixed(3)+'px,'+t.y.toFixed(3)+'px,0) scale('+t.scale.toFixed(5)+')');
    setStyle(el,'opacity',String(geometry.opacity));
    // Compensate for transformed layer scale to retain the original blur.
    const b=geometry.abs*geometry.abs*data.settings.blur/Math.max(t.scale,.01);
    setStyle(el,'filter',b<.005?'none':'blur('+b.toFixed(2)+'px)');
    setStyle(el,'zIndex',String(geometry.z));
  }
  const idx=modulo(Math.round(p),n);
  if(idx!==current){current=idx;const look=data.looks[idx];lookName.textContent=look.name;lookDesc.textContent=look.description;lookNumber.textContent=String(idx+1).padStart(2,'0')+' / '+String(n).padStart(2,'0');progressBar.style.width=((idx+1)/n*100)+'%';dotEls.forEach((el,i)=>{el.classList.toggle('on',i===idx);el.setAttribute('aria-current',i===idx?'true':'false')});lookProducts.innerHTML=look.products.map(product).filter(Boolean).map(x=>productCard(x,true)).join('')}
}
function tick(t){
  if(!data||view!=='runway'||!runwayReady){stopAnimation();return}
  const dt=last?Math.min(50,t-last):16;last=t;
  p=reduced.matches?target:p+(target-p)*(1-Math.exp(-dt*data.settings.speed/1000));
  if(Math.abs(p-target)<.001)p=target;
  paint();
  if(p!==target||dragging)raf=requestAnimationFrame(tick);
  else{raf=0;last=0;stage.classList.remove('is-animating');if(Math.abs(p)>data.looks.length*10){target=p=modulo(p,data.looks.length);paint()}}
}
function animate(){if(!data||view!=='runway'||!runwayReady)return;if(!raf){last=0;stage.classList.add('is-animating');raf=requestAnimationFrame(tick)}}
function step(dir){if(!data||!runwayReady)return;target=Math.round(target)+dir;warmNear(target,1.9);animate()}
function goto(i){if(!data||!runwayReady)return;const n=data.looks.length;target=Math.round(target)+modulo(i-Math.round(target)+n/2,n)-n/2;warmNear(target,1.9);animate()}
stage.addEventListener('pointerdown',e=>{if(!data||!runwayReady||e.button!==0)return;dragging=true;startX=e.clientX;startTarget=target;moved=0;stageLeft=stage.getBoundingClientRect().left;stage.setPointerCapture(e.pointerId);stage.classList.add('dragging');warmNear(p,1.95);animate()});
stage.addEventListener('pointermove',e=>{if(!dragging)return;let dx=e.clientX-startX;moved=Math.max(moved,Math.abs(dx));target=startTarget-dx/Math.max(100,stageW*.29);warmNear(target,1.9);animate()});
function end(e){if(!dragging)return;dragging=false;stage.classList.remove('dragging');if(moved<8&&e.type==='pointerup'){let x=(e.clientX-stageLeft)/stageW;if(x<.32)step(-1);else if(x>.68)step(1);else target=Math.round(target)}else target=Math.round(target);warmNear(target,1.9);animate()}
stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);stage.addEventListener('lostpointercapture',end);
let wheel;stage.addEventListener('wheel',e=>{if(view!=='runway'||!runwayReady)return;e.preventDefault();target+=Math.max(-100,Math.min(100,e.deltaY||e.deltaX))/260;warmNear(target,1.9);animate();clearTimeout(wheel);wheel=setTimeout(()=>{target=Math.round(target);animate()},140)},{passive:false});
stage.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();step(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)}});
new ResizeObserver(entries=>{if(!runwayReady)return;const rect=entries[0].contentRect;measureStage(rect.width,rect.height);if(!raf)paint()}).observe(stage);
function renderCatalog(){
  if(!data)return;
  if(!catalogReady){productsEl.innerHTML=data.products.map((x,i)=>productCard(x,false,i)).join('')+'<p id="noProducts" hidden>Tidak ada produk yang sesuai.</p>';catalogReady=true}
  let empty=productsEl.querySelector('#noProducts');if(!empty){empty=document.createElement('p');empty.id='noProducts';empty.textContent='Tidak ada produk yang sesuai.';productsEl.append(empty)}
  const q=searchEl.value.toLowerCase().trim(),cat=categoryEl.value;let count=0;
  for(const card of productsEl.querySelectorAll('[data-card]')){const x=product(card.dataset.card),show=x&&(cat==='Semua'||x.category===cat)&&[x.name,x.category,x.description].join(' ').toLowerCase().includes(q);card.hidden=!show;if(show)count++}
  empty.hidden=count>0;syncFavorites();
}
function showProduct(id){const x=product(id);if(!x)return;const d=$('#detail');$('#detailBody').innerHTML='<div class="detail-grid"><img src="'+esc(x.image)+'" alt="'+esc(altFor(x))+'"><div class="detail-info"><p class="eyebrow">'+esc(x.category)+'</p><h2>'+esc(x.name)+'</h2><strong>'+money(x.price)+'</strong><p>'+esc(x.description)+'</p><p>Stok: '+x.stock+' · Warna: '+esc(x.color)+'</p><label for="size">Ukuran</label><select id="size">'+x.sizes.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select><button class="primary" data-add="'+esc(x.id)+'" '+(!x.stock?'disabled':'')+'>'+(!x.stock?'Stok habis':'Tambahkan ke tas')+' <span>+</span></button><button class="textlink" data-fav="'+esc(x.id)+'">'+(favorites.includes(id)?'Hapus dari favorit':'Simpan ke favorit')+'</button></div></div>';if(!d.open)d.showModal()}
function add(id,size){const x=product(id);if(!x||!x.sizes.includes(size))return;let total=Object.entries(cart).filter(([k])=>k.startsWith(id+'|')).reduce((a,[,v])=>a+v,0);if(total>=x.stock){notify('Jumlah melebihi stok tersedia');return}const key=id+'|'+size;cart[key]=(cart[key]||0)+1;refreshCounts();notify('Ditambahkan ke tas');$('#detail').close()}
function toggleFav(id){favorites=favorites.includes(id)?favorites.filter(v=>v!==id):[...favorites,id];refreshCounts();if($('#detail').open)showProduct(id);if($('#drawer').open)renderDrawer();notify(favorites.includes(id)?'Disimpan ke favorit':'Dihapus dari favorit')}
function renderDrawer(){let body=$('#drawerBody'),bottom=$('#drawerBottom');$('#drawerTitle').textContent=drawerMode==='fav'?'Favorit':'Tas belanja';if(drawerMode==='fav'){body.innerHTML=favorites.length?favorites.map(id=>{let x=product(id);return '<div class="cart-row"><img src="'+esc(x.image)+'" alt=""><div><h3><a href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'">'+esc(x.name)+'</a></h3><p>'+money(x.price)+'</p><button class="textlink" data-product="'+id+'">Detail</button></div><button data-fav="'+id+'" aria-label="Hapus favorit">×</button></div>'}).join(''):'<p>Belum ada favorit.</p>';bottom.innerHTML='';return}let total=0;body.innerHTML=Object.entries(cart).filter(([,q])=>q>0).map(([k,q])=>{const [id,size]=k.split('|'),x=product(id);total+=q*x.price;return '<div class="cart-row"><img src="'+esc(x.image)+'" alt=""><div><h3><a href="'+esc(productPath(x))+'" data-product-link="'+esc(x.id)+'">'+esc(x.name)+'</a></h3><p>'+esc(size)+' · '+money(x.price)+'</p><div class="qty"><button data-qty="'+esc(k)+'" data-delta="-1" aria-label="Kurangi">−</button>'+q+'<button data-qty="'+esc(k)+'" data-delta="1" aria-label="Tambah">+</button></div></div><button data-remove="'+esc(k)+'" aria-label="Hapus">×</button></div>'}).join('')||'<p>Tas Anda masih kosong.</p>';bottom.innerHTML=total?'<div class="cart-total"><span>Subtotal</span><strong>'+money(total)+'</strong></div><button class="primary" id="checkout">'+(data.settings.whatsapp?'Pesan via WhatsApp ↗':'Salin rincian pesanan')+'</button><p class="drawer-note">'+(data.settings.whatsapp?'Harga, ketersediaan, dan pengiriman dikonfirmasi admin butik.':'Nomor WhatsApp belum diatur oleh admin. Ini adalah katalog demo.')+'</p>':''}
function openDrawer(mode){drawerMode=mode;renderDrawer();if(!$('#drawer').open)$('#drawer').showModal()}
async function checkout(){let total=0,lines=Object.entries(cart).filter(([,q])=>q>0).map(([k,q])=>{const [id,size]=k.split('|'),x=product(id);total+=q*x.price;return q+' × '+x.name+' ('+size+') — '+money(q*x.price)});if(!lines.length)return;const msg='Halo '+data.settings.brand+', saya ingin memesan:\n'+lines.join('\n')+'\nSubtotal: '+money(total)+'\nMohon konfirmasi stok & pengiriman.';if(data.settings.whatsapp)window.open('https://wa.me/'+data.settings.whatsapp+'?text='+encodeURIComponent(msg),'_blank','noopener,noreferrer');else try{await navigator.clipboard.writeText(msg);notify('Rincian pesanan disalin')}catch{notify('Tidak dapat menyalin pesanan')}}
document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&data&&isPreview){if(a.dataset.view){e.preventDefault();viewPage(a.dataset.view);return}if(a.dataset.productLink){e.preventDefault();showProduct(a.dataset.productLink);return}if(a.id==='brand'){e.preventDefault();viewPage('runway');return}}let b=e.target.closest('button');if(!b||!data)return;const ds=b.dataset;if(ds.view)viewPage(ds.view);if(ds.look!==undefined)goto(+ds.look);if(ds.product){if($('#drawer').open)$('#drawer').close();showProduct(ds.product)}if(ds.fav)toggleFav(ds.fav);if(ds.add)add(ds.add,$('#size').value);if(ds.qty){let [id,sz]=ds.qty.split('|');if(+ds.delta>0){let x=product(id),sum=Object.entries(cart).filter(([k])=>k.startsWith(id+'|')).reduce((a,[,v])=>a+v,0);if(sum>=x.stock){notify('Stok tersisa terbatas');return}}cart[ds.qty]=Math.max(0,(cart[ds.qty]||0)+Number(ds.delta));if(!cart[ds.qty])delete cart[ds.qty];refreshCounts();renderDrawer()}if(ds.remove){delete cart[ds.remove];refreshCounts();renderDrawer()}if(b.id==='checkout')checkout()});
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);$('#shopLook').onclick=()=>{if(!data||current<0)return;let ids=data.looks[current].products;if(ids.length===1)showProduct(ids[0]);else $('#lookProducts').scrollIntoView({behavior:'smooth'})};$('#bagOpen').onclick=()=>data&&openDrawer('cart');$('#favOpen').onclick=()=>data&&openDrawer('fav');$('#closeDrawer').onclick=()=>$('#drawer').close();$('.close-detail').onclick=()=>$('#detail').close();$('#search').oninput=renderCatalog;$('#category').onchange=renderCatalog;
try{
  const embedded=$('#store-data');
  if(embedded){data=JSON.parse(embedded.textContent);build(true)}
  else{const r=await fetch('/api/store',{cache:'no-store'});if(!r.ok)throw Error('API');data=(await r.json()).data;build(false)}
}catch(e){notify('Katalog belum dapat dimuat. Coba refresh halaman.');console.error(e)}
if(isPreview&&parent!==window)addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent||e.data?.type!=='atelier-preview')return;const next=e.data.data;if(!next?.looks?.length||!next?.products?.length)return;data=next;current=-1;p=target=0;build(false)});
