import assert from 'node:assert/strict';
import {runwayDistance,runwayProjection,runwayTransform} from '../src/runway.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
let checks=0;
// Ensure the fixed-size compositor layers retain original center, foot, size,
// opacity and perspective, including extremely narrow and tall viewports.
for(const [W,H] of [[700,720],[360,490],[290,490],[345,490],[260,600],[1100,450]])for(const n of [1,2,4,5,20])for(const p of [-3.5,-.01,0,.45,1,1.55,9.9])for(let i=0;i<n;i++)for(const ratio of [.35,.5,.58,.8,1.2]){
  const d=((i-p+n/2)%n+n)%n-n/2,abs=Math.abs(d),scale=Math.max(.27,1/(1+abs*.48)),x=W*(.5+Math.sign(d)*(.40*(1-Math.exp(-abs*1.15)))),foot=H*(.91-.12*Math.min(abs,2)),height=H*.83*scale,width=Math.min(W*.88,height*.58),opacity=Math.max(0,Math.min(1,1-(abs-1)*1.1));
  const g=runwayProjection(runwayDistance(i,p,n)),t=runwayTransform(g,W,H,ratio);
  close(g.scale,scale);close(g.opacity,opacity);close(t.x+t.baseWidth/2,x);close(t.y+t.baseHeight,foot);
  const expectedWidth=Math.min(width,height*ratio),actualWidth=Math.min(t.baseWidth,t.baseHeight*ratio)*t.scale;
  close(expectedWidth,actualWidth);close(expectedWidth/ratio,actualWidth/ratio);assert.equal(g.z,100-Math.round(abs*15));
  checks++;
}
console.log('PASS: '+checks+' projection comparisons vs original runway geometry, model fit, opacity and wrap-around');
