const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data,revision,media=[],tab='settings',dirty=false,timer;
const pendingNew={};
let sortMode=false,dragState=null;
async function api(path,options={}){let r=await fetch(path,{...options,headers:{...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...options.headers},cache:'no-store'});let j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Permintaan gagal: '+r.status);return j}
function status(s,type=''){let e=$('#status');e.textContent=s;e.className=type}
async function load(){let saved=await api('/api/admin/store');data=saved.data;revision=saved.revision;media=(await api('/api/admin/media')).media;dirty=false;sortMode=false;for(const key of Object.keys(pendingNew))delete pendingNew[key];render();status('Versi '+revision+' · tersimpan','good');$('#login').hidden=true;$('#app').hidden=false;$('#logout').hidden=false;if($('#preview').getAttribute('src')!=='/?preview=1')$('#preview').src='/?preview=1';else preview()}
$('#loginForm').onsubmit=async e=>{e.preventDefault();$('#loginStatus').textContent='Menghubungkan…';try{await api('/api/admin/login',{method:'POST',body:JSON.stringify({key:$('#key').value})});$('#key').value='';await load()}catch(e){$('#loginStatus').textContent=e.message}};
$('#logout').onclick=async()=>{try{await api('/api/admin/logout',{method:'POST'});location.reload()}catch(e){status(e.message,'error')}};
function preview(){clearTimeout(timer);timer=setTimeout(()=>$('#preview').contentWindow?.postMessage({type:'atelier-preview',data},location.origin),150)}
$('#preview').onload=()=>data&&preview();
function touch(message='Draft belum diterbitkan',type=''){dirty=true;status(message,type);preview()}
function field(name,key,val,type='text',more=''){return '<label>'+esc(name)+'</label><input data-key="'+key+'" type="'+type+'" value="'+esc(val)+'" '+more+'>'}
function area(name,key,val,more=''){return '<label>'+esc(name)+'</label><textarea data-key="'+key+'" '+more+'>'+esc(val)+'</textarea>'}
function mediaField(val){return '<label>Gambar dari pustaka media</label><div class="media-select"><img src="'+esc(val)+'" alt=""><select data-key="image"><option value="">Pilih gambar</option>'+media.map(m=>'<option value="'+esc('/media/'+m.key)+'" '+(val==='/media/'+m.key?'selected':'')+'>'+esc(m.filename)+'</option>').join('')+'</select></div>'}
function seoPanel(s){
  const image=s.ogImage||'/og-cover-v1.jpg';
  const compatible=media.filter(m=>['image/jpeg','image/png'].includes(m.mime));
  return '<div class="panel seo-panel"><h3>SEO &amp; preview berbagi link</h3><p>Atur tampilan link saat dibagikan di WhatsApp, Facebook, dan platform lain. Kosongkan judul dan deskripsi untuk menggunakan nama butik serta deskripsi hero secara otomatis.</p>'+
    field('Judul SEO / Open Graph','seoTitle',s.seoTitle||'','text','maxlength="100" placeholder="Otomatis dari nama butik"')+
    area('Deskripsi SEO / Open Graph','seoDescription',s.seoDescription||'','maxlength="200" placeholder="Otomatis dari deskripsi hero"')+
    '<label>Gambar preview link (JPEG/PNG)</label><div class="og-preview"><img src="'+esc(image)+'" alt="Preview gambar berbagi"><select data-key="ogImage"><option value="">Gunakan gambar bawaan 1200 × 630</option>'+compatible.map(m=>'<option value="'+esc('/media/'+m.key)+'" '+(s.ogImage==='/media/'+m.key?'selected':'')+'>'+esc(m.filename)+'</option>').join('')+'</select></div>'+
    field('Teks alternatif gambar (opsional)','ogImageAlt',s.ogImageAlt||'','text','maxlength="160"')+
    '<p>Untuk gambar sendiri, unggah JPEG/PNG berukuran 1200 × 630 px di Pustaka media, lalu pilih di sini. Perubahan metadata aktif setelah diterbitkan.</p></div>';
}
const tabs={settings:'Pengaturan website',looks:'Koleksi runway',products:'Produk & stok',media:'Pustaka media'};
function moveButtons(list,index){
  const item=data[list][index],name=esc(item.name||'Tanpa nama');
  return '<button type="button" class="secondary move-button" data-move="-1" aria-label="Naikkan '+name+'" title="Naik satu urutan" '+(index===0?'disabled':'')+'>↑</button> <button type="button" class="secondary move-button" data-move="1" aria-label="Turunkan '+name+'" title="Turun satu urutan" '+(index===data[list].length-1?'disabled':'')+'>↓</button>';
}
function listTools(list){
  const label=list==='looks'?'look':'produk';
  return '<div class="list-tools"><button type="button" class="secondary" data-new="'+list+'">+ Tambah '+label+'</button><button type="button" class="secondary sort-toggle" data-sort-toggle>⇅ Atur urutan</button></div>';
}
function sortView(list){
  const rows=data[list].map((item,index)=>'<li class="sort-item" data-sort-row data-list="'+list+'" data-index="'+index+'" data-id="'+esc(item.id)+'"><span class="sort-handle" draggable="false" title="Tahan dan geser" aria-hidden="true">⠿</span><span class="sort-rank">'+(index+1)+'</span><img src="'+esc(item.image)+'" alt="" loading="lazy" draggable="false"><span class="sort-name">'+esc(item.name||'Tanpa nama')+'</span><div class="sort-actions">'+moveButtons(list,index)+'</div></li>').join('');
  return '<div class="sort-panel"><div class="sort-header"><h3>Atur urutan '+(list==='looks'?'runway':'produk')+'</h3><button type="button" class="secondary sort-toggle" data-sort-toggle>✓ Selesai</button></div><p>Tahan dan geser ikon ⠿ dengan mouse atau jari. Gunakan ↑ dan ↓ untuk memindahkan satu posisi. Urutan pertama tampil paling awal di website.</p><ol class="sort-list" aria-label="Urutan '+(list==='looks'?'runway':'produk')+'">'+rows+'</ol><button type="button" class="primary" data-sort-toggle>Selesai mengatur urutan</button></div>';
}
function render(){clearDrag();$('#title').textContent=tabs[tab];$$('[data-tab]').forEach(e=>e.classList.toggle('on',e.dataset.tab===tab));let html='';if(sortMode&&['looks','products'].includes(tab)){$('#editor').innerHTML=sortView(tab);return}if(tab==='settings'){const s=data.settings;html='<div class="panel" data-settings>'+field('Nama butik','brand',s.brand)+field('Label koleksi','season',s.season)+area('Judul utama','headline',s.headline)+area('Deskripsi hero','intro',s.intro)+area('Cerita butik','about',s.about)+field('Nomor WhatsApp (format internasional, contoh 628…)','whatsapp',s.whatsapp,'tel')+'<div class="row">'+field('Warna aksen','accent',s.accent,'color')+field('Kecepatan animasi (3–15)','speed',s.speed,'number','min="3" max="15" step="0.5"')+'</div>'+field('Blur kedalaman (0–4)','blur',s.blur,'number','min="0" max="4" step="0.1"')+'<p>Nomor kosong menonaktifkan pengiriman WhatsApp.</p></div>'+seoPanel(s)}
if(tab==='looks'){html='<p>Atur urutan look, foto model, dan produk yang ditampilkan bersamaan.</p>'+listTools('looks')+data.looks.map((x,i)=>'<div class="entry" data-list="looks" data-index="'+i+'"><h3>'+esc(x.name)+'<span class="entry-actions">'+moveButtons('looks',i)+' <button class="secondary danger" data-delete>Hapus</button></span></h3>'+field('Nama look','name',x.name)+area('Deskripsi','description',x.description)+mediaField(x.image)+'<label>Produk dalam look ini</label><div class="chiplist">'+data.products.map(p=>'<label><input type="checkbox" data-product="'+esc(p.id)+'" '+(x.products.includes(p.id)?'checked':'')+'>'+esc(p.name)+'</label>').join('')+'</div></div>').join('')}
if(tab==='products'){html=listTools('products')+data.products.map((x,i)=>'<div class="entry" data-list="products" data-index="'+i+'"><h3>'+esc(x.name)+'<span class="entry-actions">'+moveButtons('products',i)+' <button class="secondary danger" data-delete>Hapus</button></span></h3>'+field('Nama produk','name',x.name)+mediaField(x.image)+'<div class="row">'+field('Kategori','category',x.category)+field('Warna','color',x.color)+field('Harga (Rp)','price',x.price,'number','min="0" step="1"')+field('Stok total','stock',x.stock,'number','min="0" step="1"')+'</div>'+field('Ukuran (pisahkan koma)','sizes',x.sizes.join(', '))+area('Deskripsi','description',x.description)+'</div>').join('')}
if(tab==='media'){html='<div class="panel"><h3>Unggah media</h3><form id="upload"><label>PNG, WebP atau JPEG · maksimal 3 MB per file</label><input type="file" name="file" accept="image/png,image/jpeg,image/webp" required><button class="primary">Unggah</button></form></div><div class="media-grid">'+media.map(m=>'<div class="media-tile"><img loading="lazy" src="/media/'+esc(m.key)+'" alt=""><span>'+esc(m.filename)+'</span></div>').join('')+'</div>'}
$('#editor').innerHTML=html;if(tab==='media')$('#upload').onsubmit=async e=>{e.preventDefault();try{status('Mengunggah…');let f=new FormData(e.target);await api('/api/admin/media',{method:'POST',body:f});media=(await api('/api/admin/media')).media;render();status('Unggahan selesai','good')}catch(e){status(e.message,'error')}}}
function findObj(e){let row=e.closest('[data-list]');return row?data[row.dataset.list][Number(row.dataset.index)]:data.settings}
$('#editor').addEventListener('input',e=>{let a=e.target,ds=a.dataset,obj=findObj(a);if(ds.key){let val=a.type==='number'?Number(a.value):a.value;if(ds.key==='sizes')val=String(val).split(',').map(x=>x.trim()).filter(Boolean);obj[ds.key]=val;if(ds.key==='name'){const row=a.closest('[data-list]');if(row){row.querySelector('h3').firstChild.nodeValue=val||'Tanpa nama';const list=row.dataset.list;if(obj.id===pendingNew[list]&&val.trim()&&val!==(list==='looks'?'Look baru':'Produk baru'))delete pendingNew[list]}}if(ds.key==='image'||ds.key==='ogImage'){a.previousElementSibling.src=val||(ds.key==='ogImage'?'/og-cover-v1.jpg':'')}touch()}if(ds.product){obj.products=a.checked?[...new Set([...obj.products,ds.product])]:obj.products.filter(x=>x!==ds.product);touch()}});
// Focus the newly inserted draft, including on mobile. Repeated add clicks
// reuse an as-yet-unnamed draft instead of creating duplicate placeholders.
function focusEntry(list,index){
  const input=$(`[data-list="${list}"][data-index="${index}"] [data-key="name"]`);
  if(!input)return;
  input.scrollIntoView({block:'nearest',behavior:'auto'});
  input.focus({preventScroll:true});
  input.select();
}
function addEntry(list){
  const isLook=list==='looks',label=isLook?'Look':'Produk',name=label+' baru';
  const pendingIndex=data[list].findIndex(x=>x.id===pendingNew[list]&&(!x.name.trim()||x.name===name));
  if(pendingIndex!==-1){
    status(label+' baru sudah ditambahkan ke draft. Isi namanya dahulu sebelum menambah lagi.','good');
    focusEntry(list,pendingIndex);
    return;
  }
  const id=crypto.randomUUID().slice(0,12),image=media[0]?'/media/'+media[0].key:'';
  const item=isLook?{id,name,description:'',image,products:data.products.slice(0,1).map(x=>x.id)}:{id,name,category:'Koleksi',description:'',price:0,stock:0,sizes:['S','M','L'],color:'',image};
  data[list].unshift(item);
  pendingNew[list]=id;
  render();
  touch(label+' baru ditambahkan di paling atas. Isi detailnya, lalu Simpan & terbitkan.','good');
  focusEntry(list,0);
}
function reorder(list,from,to){
  if(!['looks','products'].includes(list))return false;
  const items=data[list];
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return false;
  const [item]=items.splice(from,1);
  items.splice(to,0,item);
  render();
  touch((item.name||'Item')+' dipindahkan ke urutan '+(to+1)+'. Simpan & terbitkan untuk memperbarui website.','good');
  const selector=`[data-list="${list}"][data-index="${to}"]`;
  const direction=to<from?-1:1;
  const focus=$(`${selector} [data-move="${direction}"]:not(:disabled)`)||$(`${selector} [data-move="${-direction}"]:not(:disabled)`);
  if(focus){focus.scrollIntoView({block:'nearest',behavior:'auto'});focus.focus({preventScroll:true})}
  return true;
}
function clearDrag(){
  const state=dragState;
  if(!state)return;
  dragState=null;
  if(state.raf)cancelAnimationFrame(state.raf);
  state.row.classList.remove('dragging');
  state.target?.classList.remove('drop-before','drop-after');
  if(state.handle.hasPointerCapture?.(state.pointerId))state.handle.releasePointerCapture(state.pointerId);
}
// Pick an insertion boundary by vertical position across the entire compact
// row, not by the particular child beneath the pointer. Gaps work too.
function updateDrop(state,x,y){
  const rows=$$('[data-sort-row]').filter(row=>row.dataset.list===state.list);
  state.target?.classList.remove('drop-before','drop-after');
  state.target=null;
  state.placement=null;
  if(!rows.length)return;
  const bounds=rows[0].getBoundingClientRect();
  if(x<bounds.left-12||x>bounds.right+12)return;
  const before=rows.find(row=>{const r=row.getBoundingClientRect();return y<r.top+r.height/2});
  const target=before||rows.at(-1),placement=before?'before':'after';
  state.target=target;
  state.placement=placement;
  if(target!==state.row)target.classList.add('drop-'+placement);
}
// Keep longer lists usable when dragging near the viewport edges.
function autoScroll(state){
  if(state.raf||!state.active)return;
  const edge=72;
  const speed=state.y<edge?-Math.min(20,Math.ceil((edge-state.y)/4)):state.y>innerHeight-edge?Math.min(20,Math.ceil((state.y-(innerHeight-edge))/4)):0;
  if(!speed)return;
  state.raf=requestAnimationFrame(()=>{
    state.raf=0;
    if(dragState!==state||!state.active)return;
    const prev=scrollY;
    window.scrollBy(0,speed);
    updateDrop(state,state.x,state.y);
    if(scrollY!==prev)autoScroll(state);
  });
}
function activateDrag(state,e){
  state.x=e.clientX;state.y=e.clientY;
  if(!state.active&&Math.hypot(state.x-state.startX,state.y-state.startY)>=5){
    state.active=true;
    state.row.classList.add('dragging');
  }
  if(state.active)updateDrop(state,state.x,state.y);
}
$('#editor').addEventListener('pointerdown',e=>{
  const handle=e.target.closest('.sort-handle'),row=handle?.closest('[data-sort-row]');
  if(!sortMode||!row||row.dataset.list!==tab||e.isPrimary===false||e.button!==0)return;
  clearDrag();
  e.preventDefault();
  dragState={row,handle,list:tab,id:row.dataset.id,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,active:false};
  handle.setPointerCapture(e.pointerId);
});
$('#editor').addEventListener('pointermove',e=>{
  const state=dragState;
  if(!state||state.pointerId!==e.pointerId)return;
  e.preventDefault();
  activateDrag(state,e);
  autoScroll(state);
});
$('#editor').addEventListener('pointerup',e=>{
  const state=dragState;
  if(!state||state.pointerId!==e.pointerId)return;
  e.preventDefault();
  activateDrag(state,e);
  const list=state.list,items=data[list],from=items.findIndex(x=>x.id===state.id);
  const target=state.target?items.findIndex(x=>x.id===state.target.dataset.id):-1;
  const boundary=target+(state.placement==='after'?1:0);
  const to=boundary-(from<boundary?1:0);
  const shouldMove=state.active&&from!==-1&&target!==-1;
  clearDrag();
  if(shouldMove)reorder(list,from,to);
});
function cancelPointer(e){if(dragState?.pointerId===e.pointerId)clearDrag()}
$('#editor').addEventListener('pointercancel',cancelPointer);
$('#editor').addEventListener('lostpointercapture',cancelPointer);
$('#editor').addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;let row=b.closest('[data-list]');if(b.hasAttribute('data-sort-toggle')){sortMode=!sortMode;render();$('[data-sort-toggle]')?.focus();return}if(b.dataset.new){addEntry(b.dataset.new);return}
if(row&&b.hasAttribute('data-delete')){let list=data[row.dataset.list],i=+row.dataset.index;if(row.dataset.list==='looks'&&list.length===1){status('Minimal satu look diperlukan','error');return}if(row.dataset.list==='products'){if(list.length===1){status('Minimal satu produk diperlukan','error');return}data.looks.forEach(l=>l.products=l.products.filter(x=>x!==list[i].id))}list.splice(i,1);render();touch()}
if(row&&b.dataset.move){let i=+row.dataset.index;reorder(row.dataset.list,i,i+Number(b.dataset.move))}});
$$('[data-tab]').forEach(e=>e.onclick=()=>{tab=e.dataset.tab;sortMode=false;render()});$('#reset').onclick=()=>{if(!dirty||confirm('Buang perubahan draft?'))load().catch(e=>status(e.message,'error'))};
$('#save').onclick=async()=>{let btn=$('#save');btn.disabled=true;try{status('Menerbitkan…');let r=await api('/api/admin/store',{method:'PUT',body:JSON.stringify({data,revision})});revision=r.revision;dirty=false;for(const key of Object.keys(pendingNew))delete pendingNew[key];status('Terbit! Versi '+revision+' tersimpan','good')}catch(e){status(e.message,'error')}finally{btn.disabled=false}};
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
load().catch(()=>{});
