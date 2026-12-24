// Optional real-browser lab regression. Run against the local mock server or
// the public storefront, with a fresh context per viewport. Never submit an
// order, write to the production cart, or access the CMS.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {URL}=require('node:url');
const base=process.env.BASE_URL||'http://127.0.0.1:8787';
const trials=Math.max(1,Number(process.env.INP_TRIALS)||3);
const mobileThrottle=Math.max(1,Number(process.env.MOBILE_CPU_THROTTLE)||4);
const pathFor=path=>new URL(path,base).href;
const sleep=(page,ms)=>page.waitForTimeout(ms);
async function main(){
  const custom=process.env.CHROMIUM_MODULE? (await import(process.env.CHROMIUM_MODULE)).default:null;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||(custom?await custom.executablePath():undefined),args:custom?custom.args:[]});
  const results=[];
  try {
    for(let trial=1;trial<=trials;trial++)for(const device of ['desktop','mobile']){
      const mobile=device==='mobile';
      const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:900},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile});
      const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      if(mobile)await cdp.send('Emulation.setCPUThrottlingRate',{rate:mobileThrottle});
      const activate=async selector=>{const el=page.locator(selector);return mobile?el.tap():el.click()};
      const read=async()=>{await sleep(page,350);return JSON.parse(await page.locator('#perf-local').getAttribute('data-metrics'))};
      const waitLook=async i=>page.waitForFunction(n=>document.querySelector('#lookNumber').textContent.startsWith(String(n).padStart(2,'0')+' /'),i+1);
      const verify=m=>{
        assert.ok(m.interactions>=5,'Too few measured interactions');
        assert.ok(m.visibility==='visible'&&!m.visibilityChanges&&!m.inpPartial,'Incomplete Event Timing observations');
        assert.ok(m.idleFrameSamples>=8&&m.idleFrameP95<=50,'Browser frame cadence too slow for a trustworthy lab result');
        assert.ok(m.inp!==null&&m.inp<=200,'INP lab exceeded 200 ms: '+m.inp);
        assert.ok(m.cls!==null&&m.cls<=.1,'CLS lab exceeded 0.1: '+m.cls);
        assert.equal(m.horizontalOverflow,false);
      };
      try{
        await page.goto(pathFor('/?perf=1'),{waitUntil:'load'});
        const data=JSON.parse(await page.locator('#store-data').textContent()),count=data.looks.length;
        assert.ok(count>=2,'Need at least two runway looks');
        const inStock=new Set(data.products.filter(p=>p.stock>=3).map(p=>p.id));
        const lookIndex=data.looks.findIndex((l,i)=>i>0&&l.products.some(id=>inStock.has(id)));
        assert.ok(lookIndex>=0,'Need an in-stock product in a noninitial look for the purchase scenario');
        const productId=data.looks[lookIndex].products.find(id=>inStock.has(id));
        const product=data.products.find(p=>p.id===productId);
        const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
        await sleep(page,1700);await activate('#next');await waitLook(1);
        if(lookIndex!==1){await activate('.dot[data-look="'+lookIndex+'"]');await waitLook(lookIndex)}
        const productButton='[data-look-product="'+productId+'"] [data-product]';
        await activate(productButton);
        await page.locator('#detail[open]').waitFor();
        const detailImage=await page.locator('#detailBody img').elementHandle();
        await activate('#detail [data-order-delta="1"]');assert.equal(await page.locator('#detailQuantity').inputValue(),'2');
        await activate('#detail [data-fav]');await activate('.close-detail');await activate(productButton);
        assert.equal(await page.locator('#detailQuantity').inputValue(),'1','Reopening must reset quantity');
        assert.equal(await page.evaluate(el=>el.isConnected,detailImage),true,'Reopening the same product must reuse its image node');
        assert.equal(await page.locator('#detail [data-fav]').textContent(),'Hapus dari favorit');
        await activate('#detail [data-order-delta="1"]');
        if(data.settings.whatsapp){await activate('#detail [data-buy]');await page.getByText('Preview pesanan WhatsApp siap',{exact:true}).waitFor()}
        await activate('#detail [data-add]');await page.locator('#drawer[open]').waitFor();
        const row=await page.locator('#drawerBody .cart-row').elementHandle();
        await activate('#drawer [data-delta="1"]');
        assert.equal(await page.evaluate(el=>el.isConnected,row),true,'Quantity update rebuilt the cart row');
        assert.equal(await page.locator('[data-cart-quantity]').textContent(),'3');
        assert.equal(await page.locator('#drawerBottom .cart-total strong').textContent(),money(3*product.price));
        await activate('#drawer [data-delta="-1"]');assert.equal(await page.locator('[data-cart-quantity]').textContent(),'2');
        await activate('#drawer [data-remove]');await page.getByText('Tas Anda masih kosong.',{exact:true}).waitFor();
        assert.equal(await page.locator('#bagCount').textContent(),'0');await activate('#closeDrawer');
        await activate('.dot[data-look="'+(count-1)+'"]');await waitLook(count-1);
        await activate('#next');await waitLook(0);await activate('#prev');await waitLook(count-1);
        await sleep(page,900);
        if(mobile){
          await page.locator('#stage').scrollIntoViewIfNeeded();
          const box=await page.locator('#stage').boundingBox(),x=box.x+box.width*.75,y=Math.max(60,Math.min(780,box.y+box.height*.50));
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
          for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-box.width*.42*i/8,y}]});await sleep(page,15)}
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(page,1300);
        }
        const home=await read();verify(home);
        if(mobile&&count>=4)assert.ok(home.frameSamples>=8,'Runway frame sampling was too sparse');
        await page.goto(pathFor('/koleksi?perf=1'),{waitUntil:'load'});await sleep(page,1700);
        await page.locator('#search').pressSequentially(product.name,{delay:35});
        const card=page.locator('[data-card="'+productId+'"]');await card.waitFor({state:'visible'});
        await activate('[data-card="'+productId+'"] [data-fav]');
        await activate('[data-card="'+productId+'"] [data-product]');await page.locator('#detail[open]').waitFor();await activate('.close-detail');
        const catalog=await read();verify(catalog);
        assert.deepEqual(errors,[],'Unexpected browser errors');
        const summary=m=>({inp:m.inp,inpUpperBound:m.inpUpperBound,lcp:m.lcp,cls:m.cls,interactions:m.interactions,frameP95:m.frameP95,idleFrameP95:m.idleFrameP95,longestTask:m.longestTask});
        const result={trial,device,cpuThrottle:mobile?mobileThrottle:1,home:summary(home),catalog:summary(catalog)};
        console.log(JSON.stringify(result));results.push(result);
      }finally{await ctx.close()}
    }
  }finally{await browser.close()}
  console.log('PASS: '+results.length+' browser scenarios, INP <= 200 ms, stable cart/detail nodes, runway loop and preview ordering.');
}
main().catch(err=>{console.error(err);process.exitCode=1});
