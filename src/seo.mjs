import {runwayDistance,runwayProjection} from './runway.mjs';
const COVER='/og-cover-v1.jpg';
export const OLD_HOST='butik-fashion.naufalhawari001.workers.dev';
export const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeHTML;
export const slugify=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'')||'produk';
export const productPath=p=>'/produk/'+p.id+'/'+(p.seoSlug||slugify(p.name));
const text=(v,n)=>{const a=String(v??'').replace(/\s+/g,' ').trim();if(Array.from(a).length<=n)return a;const cut=Array.from(a).slice(0,n-1).join(''),i=cut.lastIndexOf(' ');return (i>n*.65?cut.slice(0,i):cut).trimEnd()+'…'};
const has=(o,k)=>o[k]!==undefined;
const string=(v,max)=>typeof v==='string'&&v.length<=max;
const mediaImage=(v,keys,share=false)=>v===''||(typeof v==='string'&&/^\/media\/[a-zA-Z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i.test(v)&&(!share||/\.(?:jpg|jpeg|png)$/i.test(v))&&keys.has(v.slice(7)));
export const validDomain=v=>typeof v==='string'&&v.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(v)&&!/(^|\.)workers\.dev$/.test(v)&&!/(^|\.)localhost$/.test(v);
export function validSEO(s,keys){
  for(const [k,max] of [['seoTitle',100],['seoDescription',200],['ogImageAlt',160],['catalogSeoTitle',100],['catalogSeoDescription',200],['aboutSeoTitle',100],['aboutSeoDescription',200],['seoDomain',253],['googleVerification',200]])if(has(s,k)&&!string(s[k],max))return false;
  for(const k of ['seoNoindex','catalogNoindex','aboutNoindex','seoDomainActive','seoRedirect'])if(has(s,k)&&typeof s[k]!=='boolean')return false;
  if(s.seoDomain&&!validDomain(s.seoDomain))return false;
  if(s.seoDomainActive&&!validDomain(s.seoDomain))return false;
  if(s.seoRedirect&&!s.seoDomainActive)return false;
  if(s.googleVerification&&!/^[A-Za-z0-9_-]{1,200}$/.test(s.googleVerification))return false;
  for(const k of ['ogImage','catalogOgImage','aboutOgImage','seoLogo'])if(has(s,k)&&!mediaImage(s[k],keys,k!=='seoLogo'))return false;
  return true;
}
export function validProductSEO(p,keys){
  for(const [k,max] of [['seoTitle',100],['seoDescription',200],['imageAlt',160],['ogImageAlt',160]])if(has(p,k)&&!string(p[k],max))return false;
  if(has(p,'seoSlug')&&!(p.seoSlug===''||(string(p.seoSlug,80)&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.seoSlug))))return false;
  if(has(p,'seoNoindex')&&typeof p.seoNoindex!=='boolean')return false;
  if(has(p,'ogImage')&&!mediaImage(p.ogImage,keys,true))return false;
  return true;
}
export const validLookSEO=l=>!has(l,'imageAlt')||string(l.imageAlt,160);
export const canonicalOrigin=(url,s)=>s.seoDomainActive&&validDomain(s.seoDomain)?'https://'+s.seoDomain:url.origin;
export function routeFor(path,data){
  if(path==='/'||path==='/koleksi'||path==='/cerita')return {kind:path==='/'?'home':path==='/koleksi'?'catalog':'about',path};
  const match=path.match(/^\/produk\/([A-Za-z0-9_-]{1,64})(?:\/([a-z0-9-]{1,80}))?\/?$/);
  if(!match)return null;
  const product=data.products.find(p=>p.id===match[1]);return product?{kind:'product',path:productPath(product),product}:null;
}
export function noindex(s,route){return Boolean(s.seoNoindex||(route.kind==='catalog'&&s.catalogNoindex)||(route.kind==='about'&&s.aboutNoindex)||(route.kind==='product'&&route.product.seoNoindex))}
const imageType=path=>/\.png$/i.test(path)?'image/png':/\.webp$/i.test(path)?'image/webp':'image/jpeg';
const absolute=(path,origin)=>new URL(path,origin).href;
const meta=(name,value,type='property')=>'<meta '+type+'="'+name+'" content="'+e(value)+'">';
const safeJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
const jsonld=value=>'<script type="application/ld+json">'+safeJSON(value)+'</script>';
export function seoHead(url,data,route){
  const s=data.settings,brand=text([s.brand,s.brandTagline].filter(Boolean).join(' '),120)||'Atelier Sora',origin=canonicalOrigin(url,s),canonical=absolute(route.path,origin),home=route.kind==='home',p=route.product;
  let title,description,image,alt;
  if(p){
    title=text(p.seoTitle,100)||text(p.name+' — '+brand,100);
    description=text(p.seoDescription,200)||text(p.description,160)||text(p.name+' · '+p.category+' dari '+brand,160);
    image=p.ogImage||p.image;alt=text(p.ogImageAlt,160)||text(p.imageAlt,160)||p.name;
  }else if(home){
    title=text(s.seoTitle,100)||text(brand+' — Butik Fashion & Runway Interaktif',100);
    description=text(s.seoDescription,200)||text(s.intro,160)||'Jelajahi koleksi busana modern dan temukan inspirasi gaya melalui runway interaktif.';
    image=s.ogImage||COVER;alt=text(s.ogImageAlt,160)||(s.ogImage?'Foto koleksi '+brand:'Empat tampilan koleksi busana ivory, olive, batik dan plum dari '+brand);
  }else{
    const catalog=route.kind==='catalog',prefix=catalog?'catalog':'about';
    title=text(s[prefix+'SeoTitle'],100)||text((catalog?'Koleksi Fashion':'Cerita Butik')+' — '+brand,100);
    description=text(s[prefix+'SeoDescription'],200)||text(catalog?'Jelajahi produk, harga, warna, dan ukuran koleksi '+brand+'.':s.about,160)||text('Kenali '+brand+'.',160);
    image=s[prefix+'OgImage']||s.ogImage||COVER;alt=s[prefix+'OgImage']?'Foto '+(catalog?'koleksi':'butik')+' '+brand:text(s.ogImageAlt,160)||'Foto koleksi '+brand;
  }
  const imageUrl=absolute(image,origin),preview=url.searchParams.has('preview')||url.searchParams.get('perf')==='1',blocked=preview||noindex(s,route);
  const organization={'@type':'Organization','@id':origin+'/#organization',name:brand,url:origin+'/',...(s.seoLogo?{logo:absolute(s.seoLogo,origin)}:{}),...(s.whatsapp?{telephone:'+'+s.whatsapp}:{}),...(s.contactAddress?{address:{'@type':'PostalAddress',streetAddress:s.contactAddress,addressCountry:'ID'}}:{})};
  const graph=[organization,{'@type':'WebSite','@id':origin+'/#website',url:origin+'/',name:brand,inLanguage:'id-ID',publisher:{'@id':organization['@id']}}];
  if(p){
    graph.push({'@type':'Product','@id':canonical+'#product',url:canonical,name:p.name,image:[absolute(p.image,origin)],description:p.description||p.name,sku:p.id,category:p.category,...(p.color?{color:p.color}:{}),offers:{'@type':'Offer',url:canonical,price:p.price,priceCurrency:'IDR',availability:'https://schema.org/'+(p.stock>0?'InStock':'OutOfStock'),seller:{'@id':organization['@id']}}});
  }
  if(!home)graph.push({'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Beranda',item:origin+'/'},...(p?[{'@type':'ListItem',position:2,name:'Koleksi',item:origin+'/koleksi'},{'@type':'ListItem',position:3,name:p.name,item:canonical}]:[{'@type':'ListItem',position:2,name:route.kind==='catalog'?'Koleksi':'Cerita',item:canonical}])]});
  return [
    '<title>'+e(title)+'</title>',meta('description',description,'name'),'<link rel="canonical" href="'+e(canonical)+'">',meta('robots',blocked?'noindex, nofollow':'index, follow, max-image-preview:large','name'),
    ...(s.googleVerification?[meta('google-site-verification',s.googleVerification,'name')]:[]),
    meta('og:title',title),meta('og:description',description),meta('og:type',p?'product':'website'),meta('og:url',canonical),meta('og:site_name',brand),meta('og:locale','id_ID'),
    meta('og:image',imageUrl),meta('og:image:secure_url',imageUrl),meta('og:image:type',imageType(image)),...(image===COVER?[meta('og:image:width','1200'),meta('og:image:height','630')]:[]),meta('og:image:alt',alt),
    meta('twitter:card','summary_large_image','name'),meta('twitter:title',title,'name'),meta('twitter:description',description,'name'),meta('twitter:image',imageUrl,'name'),meta('twitter:image:alt',alt,'name'),
    ...(!blocked?[jsonld({'@context':'https://schema.org','@graph':graph})]:[]),
    ...(home&&data.looks[0]?['<link rel="preload" as="image" href="'+e(data.looks[0].image)+'" fetchpriority="high">']:p?['<link rel="preload" as="image" href="'+e(p.image)+'" fetchpriority="high">']:[])
  ].join('\n');
}
const fmtPrice=price=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(price);
const altFor=p=>p.imageAlt?.trim()||p.name;
// Hydrate the same published DOM; do not replace already-painted images.
function card(p,mini=false,index=0){
  const path=e(productPath(p)),name=e(p.name),img='<img '+(mini?'width="180" height="180" decoding="async" fetchpriority="low"':(index<2?'loading="eager"':'loading="lazy"')+' decoding="async"')+' src="'+e(p.image)+'" alt="'+e(altFor(p))+'">';
  return '<article class="'+(mini?'mini':'product-card')+'" '+(mini?'data-look-product':'data-card')+'="'+e(p.id)+'"><a class="mini-image" href="'+path+'" data-product-link="'+e(p.id)+'" aria-label="Detail '+name+'">'+img+'</a>'+
    (mini?'':'<button class="heart" aria-label="Favorit '+name+'" aria-pressed="false" data-fav="'+e(p.id)+'">♡</button>')+
    '<h3><a href="'+path+'" data-product-link="'+e(p.id)+'">'+name+'</a></h3><p>'+e(fmtPrice(p.price))+' · '+e(mini?(p.stock?'Tersedia':'Habis'):p.category)+'</p><button class="'+(mini?'textlink':'primary')+'" data-product="'+e(p.id)+'">'+(mini?'Pilih ukuran':p.stock?'Pilih ukuran':'Lihat detail')+' ↗</button></article>';
}
function initialModels(looks,blur){
  return looks.map((look,index)=>{
    const projection=runwayProjection(runwayDistance(index,0,looks.length));
    if(projection.opacity<=0)return '';
    const style='--x:'+projection.center*100+'%;--foot:'+projection.foot*100+'%;--scale:'+projection.scale+';--blur:'+(projection.abs*projection.abs*blur)+'px;--z:'+projection.z+';--opacity:'+projection.opacity;
    return '<div class="model ssr-model" data-model="'+index+'" aria-hidden="'+(projection.abs>.51)+'" style="'+style+'"><img draggable="false" src="'+e(look.image)+'" alt="'+e(look.imageAlt?.trim()||look.name)+'" fetchpriority="'+(index===0?'high':'low')+'" '+(index===0?'':'decoding="async"')+'></div>';
  }).join('');
}
function clientStore(data){
  // Only public fields used by the storefront, never CMS/authentication data.
  const pick=(record,keys)=>Object.fromEntries(keys.filter(key=>record[key]!==undefined).map(key=>[key,record[key]]));
  return {settings:pick(data.settings,['brand','brandTagline','contactAddress','season','headline','intro','about','whatsapp','accent','speed','blur','seoTitle']),looks:data.looks.map(l=>pick(l,['id','name','description','image','imageAlt','products'])),products:data.products.map(p=>pick(p,['id','name','category','description','color','price','stock','sizes','image','imageAlt','seoSlug']))};
}
export function renderPage(template,url,data,route,probeVersion='',vitalsVersion=''){
  const s=data.settings,look=data.looks[0],p=route.product;
  let html=template.replace(/<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,()=>seoHead(url,data,route));
  if(url.searchParams.get('perf')==='1')html=html.replace('</head>','<script defer src="/perf-probe.js'+(probeVersion?'?v='+e(probeVersion):'')+'"></script></head>');
  if(vitalsVersion&&!url.searchParams.has('perf')&&!url.searchParams.has('preview'))html=html.replace('</head>','<script async fetchpriority="low" src="/vitals.js?v='+e(vitalsVersion)+'"></script></head>');
  html=html.replace('<body>','<body data-page="'+route.kind+'">');
  const fill=(id,value)=>{const pattern=new RegExp('(<[^>]+\\bid="'+id+'"[^>]*>)[\\s\\S]*?(<\\/[^>]+>)');html=html.replace(pattern,(_,a,_innerEnd)=>a+e(value)+_innerEnd)};
  // The brand's original nested markup is replaced in one pass, avoiding mismatched closing tags.
  html=html.replace(/(<a class="brand"[^>]*>)[\s\S]*?(<\/a>)/,(_,a,b)=>a+e(s.brand)+(s.brandTagline?'<small class="brand-subline">'+e(s.brandTagline)+'</small>':'')+b);
  if(s.brandTagline)html=html.replace('<span id="footerTagline" hidden></span>','<span id="footerTagline">'+e(s.brandTagline)+'</span>');
  if(s.contactAddress)html=html.replace('<address id="contactAddress" hidden></address>','<address id="contactAddress">'+e(s.contactAddress)+'</address>');
  if(s.whatsapp)html=html.replace('<a id="contactWhatsApp" target="_blank" rel="noopener noreferrer" hidden></a>','<a id="contactWhatsApp" target="_blank" rel="noopener noreferrer" href="https://wa.me/'+e(s.whatsapp)+'">WhatsApp: +'+e(s.whatsapp)+'</a>');
  for(const [id,value] of [['footerBrand',s.brand],['season',s.season],['headline',s.headline],['intro',s.intro],['aboutTitle',s.brand],['aboutText',s.about],['lookName',look?.name||''],['lookDesc',look?.description||'']])fill(id,value);
  html=html.replace('<select id="category" aria-label="Kategori"><option>Semua</option></select>','<select id="category" aria-label="Kategori"><option>Semua</option>'+[...new Set(data.products.map(p=>p.category))].map(c=>'<option>'+e(c)+'</option>').join('')+'</select>');
  const view=route.kind==='home'?'runway':route.kind;
  for(const name of ['runway','catalog','about','product'])html=html.replace(new RegExp('(<section id="'+name+'"[^>]*?)(?: hidden)?>'),(_,a)=>a+(view===name?'':' hidden')+'>');
  html=html.replace(/class="nav active"/g,'class="nav"').replace('class="nav" data-view="'+(view==='product'?'catalog':view)+'"','class="nav active" data-view="'+(view==='product'?'catalog':view)+'"');
  if(route.kind==='catalog')html=html.replace('<div class="product-grid" id="products"></div>','<div class="product-grid" id="products">'+data.products.map((x,i)=>card(x,false,i)).join('')+'</div>');
  if(route.kind==='home'&&look){
    html=html.replace('<div id="lookProducts"></div>','<div id="lookProducts">'+look.products.map(id=>data.products.find(p=>p.id===id)).filter(Boolean).map(x=>card(x,true)).join('')+'</div>');
    html=html.replace('<div id="models"></div>','<div id="models">'+initialModels(data.looks,s.blur)+'</div>');
    html=html.replace('<div id="dots" class="dots"></div>','<div id="dots" class="dots">'+data.looks.map((l,i)=>'<button class="dot'+(i===0?' on':'')+'" data-look="'+i+'" aria-current="'+(i===0)+'" aria-label="Lihat '+e(l.name)+'">'+String(i+1).padStart(2,'0')+'</button>').join('')+'</div>');
    html=html.replace('<span id="lookNumber">01 / 04</span>','<span id="lookNumber">01 / '+String(data.looks.length).padStart(2,'0')+'</span>').replace('<span id="progressBar"></span>','<span id="progressBar" style="width:'+(100/data.looks.length)+'%"></span>');
  }
  if(p){
    const description=e(p.description),name=e(p.name);
    html=html.replace('<!-- PRODUCT_CONTENT -->','<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Beranda</a><span>/</span><a href="/koleksi">Koleksi</a><span>/</span><span>'+name+'</span></nav><div class="detail-grid product-page-grid"><img src="'+e(p.image)+'" alt="'+e(altFor(p))+'" fetchpriority="high"><div class="detail-info"><p class="eyebrow">'+e(p.category)+'</p><h1>'+name+'</h1><strong>'+e(fmtPrice(p.price))+'</strong><p>'+description+'</p><p>Stok: '+p.stock+' · '+(p.stock?'Tersedia':'Habis')+(p.color?' · Warna: '+e(p.color):'')+'</p><p>Ukuran: '+e(p.sizes.join(', '))+'</p><button class="primary" data-product="'+e(p.id)+'" '+(!p.stock?'disabled':'')+'>'+(!p.stock?'Stok habis':'Pilih ukuran & pesan ↗')+'</button><a class="textlink" href="/koleksi">Lihat semua koleksi ↗</a></div></div>');
  }
  return html.replace('<!-- STORE_DATA -->',()=>'<script id="store-data" type="application/json">'+safeJSON(clientStore(data))+'</script>');
}
export function sitemap(url,data){
  const origin=canonicalOrigin(url,data.settings),routes=['/','/koleksi','/cerita',...data.products.map(productPath)].map(path=>routeFor(path,data)).filter(route=>!noindex(data.settings,route));
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+routes.map(route=>'<url><loc>'+e(absolute(route.path,origin))+'</loc></url>').join('\n')+'</urlset>';
}
export function robots(url,s){return 'User-agent: *\nDisallow: /api/\n'+(!s.seoNoindex?'Sitemap: '+canonicalOrigin(url,s)+'/sitemap.xml\n':'');}
