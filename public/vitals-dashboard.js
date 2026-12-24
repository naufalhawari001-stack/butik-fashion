const $=s=>document.querySelector(s);
const period=$('#period'),page=$('#page'),device=$('#device'),status=$('#status'),notice=$('#notice'),refresh=$('#refresh'),devices=$('#devices'),daily=$('#daily');
const definition={lcp:{label:'LCP',desc:'Pemuatan konten utama',limit:'Target ≤ 2.500 ms'},inp:{label:'INP',desc:'Respons interaksi',limit:'Target ≤ 200 ms'},cls:{label:'CLS',desc:'Stabilitas layout',limit:'Target ≤ 0,1'}};
const labels={good:'Baik',improve:'Perlu ditingkatkan',poor:'Buruk',insufficient:'Data belum cukup'};
const number=n=>new Intl.NumberFormat('id-ID').format(n);
const dateLabel=s=>{const [y,m,d]=s.split('-');return d+'/'+m+'/'+y};
function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e}
function format(name,m){
  if(!m||m.p75===null)return '—';
  if(m.overflow)return name==='cls'?'> 10':'> 60.000 ms';
  return '≤ '+(name==='cls'?new Intl.NumberFormat('id-ID',{maximumFractionDigits:3}).format(m.p75):number(m.p75)+' ms');
}
let current=null,request=0,controller=null;
function render(data){
  current=data;const total=data.devices.reduce((sum,d)=>sum+d.visits,0);
  status.classList.remove('error');status.textContent='Aktif · '+dateLabel(data.from)+' – '+dateLabel(data.to)+' WIB · '+number(total)+' kunjungan terukur pada filter ini · Hari ini '+number(data.todaySamples)+'/'+number(data.cap)+' laporan (semua halaman) · Diperbarui '+new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date())+' WIB';
  if(!total){notice.hidden=false;notice.textContent='Belum ada laporan pengunjung nyata untuk periode dan halaman ini. Monitoring aktif; data akan muncul setelah browser pengunjung mengirim pengukuran saat meninggalkan halaman.'}
  else if(data.cappedDays){notice.hidden=false;notice.textContent='Batas harian tercapai pada '+data.cappedDays+' hari dalam periode ini. Data merupakan sampel terbatas; hasil mungkin tidak mewakili seluruh kunjungan.'}
  else if(data.devices.some(d=>Object.values(d.metrics).some(m=>m.count<data.minSamples))){notice.hidden=false;notice.textContent='Sebagian metrik belum memiliki minimal '+data.minSamples+' sampel. Angka sementara ditampilkan tanpa menyatakan kelulusan.'}
  else notice.hidden=true;
  const sections=data.devices.map(d=>{
    const panel=node('section',undefined,'device'),head=node('div',undefined,'device-head'),grid=node('div',undefined,'metrics');
    head.append(node('h2',d.device==='mobile'?'HP & tablet':'Desktop'),node('span',number(d.visits)+' kunjungan terukur'));panel.append(head,grid);
    for(const [name,def] of Object.entries(definition)){
      const m=d.metrics[name],card=node('div',undefined,'metric');
      card.append(node('h3',def.label+' · '+def.desc),node('strong',format(name,m),'metric-value'),node('span',labels[m.status]||'Data belum cukup','badge '+(labels[m.status]?m.status:'insufficient')),node('p',number(m.count)+' sampel · '+(m.count?number(Math.round(m.good/m.count*100))+'% baik · ':'')+def.limit));grid.append(card);
    }return panel;
  });
  devices.replaceChildren(...sections);renderDaily();
}
function renderDaily(){
  if(!current)return;
  const group=current.devices.find(d=>d.device===device.value);
  if(!group||!group.visits){const row=node('tr'),cell=node('td','Belum ada kunjungan terukur pada filter ini.','empty');cell.colSpan=5;row.append(cell);daily.replaceChildren(row);return}
  daily.replaceChildren(...group.daily.map(day=>{
    const row=node('tr');row.append(node('td',dateLabel(day.date)),node('td',number(day.visits)));
    for(const name of Object.keys(definition)){const metric=day.metrics[name],cell=node('td',format(name,metric));cell.append(node('small',number(metric.count)+' sampel'));row.append(cell)}return row;
  }));
}
async function load(){
  const id=++request;controller?.abort();controller=new AbortController();refresh.disabled=true;status.classList.remove('error');status.textContent='Memuat data monitoring…';
  try{
    const query=new URLSearchParams({days:period.value,page:page.value});
    const r=await fetch('/api/admin/vitals?'+query,{cache:'no-store',signal:controller.signal});
    if(id!==request)return;
    if(r.status===401){location.replace('/admin');return}
    if(!r.ok)throw Error('Data tidak dapat dimuat. Coba lagi.');
    const data=await r.json();if(id===request)render(data);
  }catch(e){if(id===request&&e.name!=='AbortError'){status.textContent='Gagal memuat monitoring. Klik Muat ulang untuk mencoba lagi.';status.classList.add('error')}}
  finally{if(id===request)refresh.disabled=false}
}
period.onchange=page.onchange=refresh.onclick=load;device.onchange=renderDaily;
setInterval(()=>{if(document.visibilityState==='visible')load()},300000);
load();
