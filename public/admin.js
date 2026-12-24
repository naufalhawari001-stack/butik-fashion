const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data,revision,media=[],tab='settings',dirty=false,timer;
const pendingNew={};
async function api(path,options={}){let r=await fetch(path,{...options,headers:{...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...options.headers},cache:'no-store'});let j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Permintaan gagal: '+r.status);return j}
function status(s,type=''){let e=$('#status');e.textContent=s;e.className=type}
async function load(){let saved=await api('/api/admin/store');data=saved.data;revision=saved.revision;media=(await api('/api/admin/media')).media;dirty=false;for(const key of Object.keys(pendingNew))delete pendingNew[key];render();status('Versi '+revision+' · tersimpan','good');$('#login').hidden=true;$('#app').hidden=false;$('#logout').hidden=false;if($('#preview').getAttribute('src')!=='/?preview=1')$('#preview').src='/?preview=1';else preview()}
$('#loginForm').onsubmit=async e=>{e.preventDefault();$('#loginStatus').textContent='Menghubungkan…';try{await api('/api/admin/login',{method:'POST',body:JSON.stringify({key:$('#key').value})});$('#key').value='';await load()}catch(e){$('#loginStatus').textContent=e.message}};
$('#logout').onclick=async()=>{try{await api('/api/admin/logout',{method:'POST'});location.reload()}catch(e){status(e.message,'error')}};
function preview(){clearTimeout(timer);timer=setTimeout(()=>$('#preview').contentWindow?.postMessage({type:'atelier-preview',data},location.origin),150)}
$('#preview').onload=()=>data&&preview();
function touch(message='Draft belum diterbitkan',type=''){dirty=true;status(message,type);preview()}
function field(name,key,val,type='text',more=''){return '<label>'+esc(name)+'</label><input data-key="'+key+'" type="'+type+'" value="'+esc(val)+'" '+more+'>'}
function area(name,key,val){return '<label>'+esc(name)+'</label><textarea data-key="'+key+'">'+esc(val)+'</textarea>'}
function mediaField(val){return '<label>Gambar dari pustaka media</label><div class="media-select"><img src="'+esc(val)+'" alt=""><select data-key="image"><option value="">Pilih gambar</option>'+media.map(m=>'<option value="'+esc('/media/'+m.key)+'" '+(val==='/media/'+m.key?'selected':'')+'>'+esc(m.filename)+'</option>').join('')+'</select></div>'}
const tabs={settings:'Pengaturan website',looks:'Koleksi runway',products:'Produk & stok',media:'Pustaka media'};
function render(){$('#title').textContent=tabs[tab];$$('[data-tab]').forEach(e=>e.classList.toggle('on',e.dataset.tab===tab));let html='';if(tab==='settings'){const s=data.settings;html='<div class="panel" data-settings>'+field('Nama butik','brand',s.brand)+field('Label koleksi','season',s.season)+area('Judul utama','headline',s.headline)+area('Deskripsi hero','intro',s.intro)+area('Cerita butik','about',s.about)+field('Nomor WhatsApp (format internasional, contoh 628…)','whatsapp',s.whatsapp,'tel')+'<div class="row">'+field('Warna aksen','accent',s.accent,'color')+field('Kecepatan animasi (3–15)','speed',s.speed,'number','min="3" max="15" step="0.5"')+'</div>'+field('Blur kedalaman (0–4)','blur',s.blur,'number','min="0" max="4" step="0.1"')+'<p>Nomor kosong menonaktifkan pengiriman WhatsApp.</p></div>'}
if(tab==='looks'){html='<p>Atur urutan look, foto model, dan produk yang ditampilkan bersamaan.</p><button class="secondary" data-new="looks">+ Tambah look</button><div style="height:12px"></div>'+data.looks.map((x,i)=>'<div class="entry" data-list="looks" data-index="'+i+'"><h3>'+esc(x.name)+'<span><button class="secondary" data-move="-1" '+(!i?'disabled':'')+'>↑</button> <button class="secondary" data-move="1" '+(i===data.looks.length-1?'disabled':'')+'>↓</button> <button class="secondary danger" data-delete>Hapus</button></span></h3>'+field('Nama look','name',x.name)+area('Deskripsi','description',x.description)+mediaField(x.image)+'<label>Produk dalam look ini</label><div class="chiplist">'+data.products.map(p=>'<label><input type="checkbox" data-product="'+esc(p.id)+'" '+(x.products.includes(p.id)?'checked':'')+'>'+esc(p.name)+'</label>').join('')+'</div></div>').join('')}
if(tab==='products'){html='<button class="secondary" data-new="products">+ Tambah produk</button><div style="height:12px"></div>'+data.products.map((x,i)=>'<div class="entry" data-list="products" data-index="'+i+'"><h3>'+esc(x.name)+'<button class="secondary danger" data-delete>Hapus</button></h3>'+field('Nama produk','name',x.name)+mediaField(x.image)+'<div class="row">'+field('Kategori','category',x.category)+field('Warna','color',x.color)+field('Harga (Rp)','price',x.price,'number','min="0" step="1"')+field('Stok total','stock',x.stock,'number','min="0" step="1"')+'</div>'+field('Ukuran (pisahkan koma)','sizes',x.sizes.join(', '))+area('Deskripsi','description',x.description)+'</div>').join('')}
if(tab==='media'){html='<div class="panel"><h3>Unggah media</h3><form id="upload"><label>PNG, WebP atau JPEG · maksimal 3 MB per file</label><input type="file" name="file" accept="image/png,image/jpeg,image/webp" required><button class="primary">Unggah</button></form></div><div class="media-grid">'+media.map(m=>'<div class="media-tile"><img loading="lazy" src="/media/'+esc(m.key)+'" alt=""><span>'+esc(m.filename)+'</span></div>').join('')+'</div>'}
$('#editor').innerHTML=html;if(tab==='media')$('#upload').onsubmit=async e=>{e.preventDefault();try{status('Mengunggah…');let f=new FormData(e.target);await api('/api/admin/media',{method:'POST',body:f});media=(await api('/api/admin/media')).media;render();status('Unggahan selesai','good')}catch(e){status(e.message,'error')}}}
function findObj(e){let row=e.closest('[data-list]');return row?data[row.dataset.list][Number(row.dataset.index)]:data.settings}
$('#editor').addEventListener('input',e=>{let a=e.target,ds=a.dataset,obj=findObj(a);if(ds.key){let val=a.type==='number'?Number(a.value):a.value;if(ds.key==='sizes')val=String(val).split(',').map(x=>x.trim()).filter(Boolean);obj[ds.key]=val;if(ds.key==='name'){const row=a.closest('[data-list]');if(row){row.querySelector('h3').firstChild.nodeValue=val||'Tanpa nama';const list=row.dataset.list;if(obj.id===pendingNew[list]&&val.trim()&&val!==(list==='looks'?'Look baru':'Produk baru'))delete pendingNew[list]}}if(ds.key==='image'){a.previousElementSibling.src=val}touch()}if(ds.product){obj.products=a.checked?[...new Set([...obj.products,ds.product])]:obj.products.filter(x=>x!==ds.product);touch()}});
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
$('#editor').addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;let row=b.closest('[data-list]');if(b.dataset.new){addEntry(b.dataset.new);return}
if(row&&b.hasAttribute('data-delete')){let list=data[row.dataset.list],i=+row.dataset.index;if(row.dataset.list==='looks'&&list.length===1){status('Minimal satu look diperlukan','error');return}if(row.dataset.list==='products'){if(list.length===1){status('Minimal satu produk diperlukan','error');return}data.looks.forEach(l=>l.products=l.products.filter(x=>x!==list[i].id))}list.splice(i,1);render();touch()}
if(row&&b.dataset.move){let list=data[row.dataset.list],i=+row.dataset.index,j=i+Number(b.dataset.move);if(j>=0&&j<list.length){[list[i],list[j]]=[list[j],list[i]];render();touch()}}});
$$('[data-tab]').forEach(e=>e.onclick=()=>{tab=e.dataset.tab;render()});$('#reset').onclick=()=>{if(!dirty||confirm('Buang perubahan draft?'))load().catch(e=>status(e.message,'error'))};
$('#save').onclick=async()=>{let btn=$('#save');btn.disabled=true;try{status('Menerbitkan…');let r=await api('/api/admin/store',{method:'PUT',body:JSON.stringify({data,revision})});revision=r.revision;dirty=false;for(const key of Object.keys(pendingNew))delete pendingNew[key];status('Terbit! Versi '+revision+' tersimpan','good')}catch(e){status(e.message,'error')}finally{btn.disabled=false}};
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
load().catch(()=>{});
