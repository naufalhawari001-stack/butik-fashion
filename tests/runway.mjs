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

// Phone snap keyframes: preserve exact start/end, original easing and visible
// geometry, including cyclic seams, narrow width caps, interrupted motion and
// every supported animation speed. Compare interpolation, not merely endpoints.
import {runwayMotion,runwayProgressAt,runwayMotionSamples,runwayPose,runwayFrame,runwayParticipants,runwayFitBreakpoint} from '../src/runway.mjs';
let animationChecks=0,largestPositionError=0,largestHeightError=0,largestOpacityError=0,largestBlurError=0,maxSamples=0;
const mix=(a,b,t)=>a+(b-a)*t;
for(const count of [4,5,20])for(const width of [260,345,390,570])for(const height of [315,490])for(const speed of [3,9,15])for(const ratio of [.35,.5,.53,.8,1.2])for(const [from,to] of [[0,1],[0,-1],[-.38,2],[-.9,0],[4,5],[4.93,5],[.3,3],[2,0]]){
  const motion=runwayMotion(from,to,speed),fit=runwayFitBreakpoint(width,height,ratio);
  const samples=runwayMotionSamples(motion,fit===null?[]:[fit]),participants=runwayParticipants(from,to,count);
  maxSamples=Math.max(maxSamples,samples.length);
  assert.equal(samples[0].offset,0);assert.equal(samples.at(-1).offset,1);
  close(samples[0].progress,from);close(samples.at(-1).progress,to);
  for(let j=1;j<samples.length;j++){
    const a=samples[j-1],b=samples[j];assert.ok(b.offset>a.offset);
    assert.ok(to>from?b.progress>=a.progress:b.progress<=a.progress);
    const fraction=.5,progress=runwayProgressAt(motion,mix(a.offset,b.offset,fraction)*motion.duration);
    for(let i=0;i<count;i++){
      const l=runwayPose(i,a.progress,count,width,height,ratio,4),r=runwayPose(i,b.progress,count,width,height,ratio,4),e=runwayPose(i,progress,count,width,height,ratio,4);
      if(e.projection.opacity>0)assert.ok(participants.includes(i),'visible model omitted');
      if(Math.max(l.projection.opacity,r.projection.opacity,e.projection.opacity)<.005)continue;
      const posErr=Math.max(Math.abs(e.transform.x-mix(l.transform.x,r.transform.x,fraction)),Math.abs(e.transform.y-mix(l.transform.y,r.transform.y,fraction)));
      const heightErr=Math.abs(e.transform.scale-mix(l.transform.scale,r.transform.scale,fraction))*e.transform.baseHeight;
      const opacityErr=Math.abs(e.projection.opacity-mix(l.projection.opacity,r.projection.opacity,fraction));
      const blurErr=Math.abs(e.screenBlur-mix(l.screenBlur,r.screenBlur,fraction));
      largestPositionError=Math.max(largestPositionError,posErr);largestHeightError=Math.max(largestHeightError,heightErr);largestOpacityError=Math.max(largestOpacityError,opacityErr);largestBlurError=Math.max(largestBlurError,blurErr);
      assert.ok(posErr<1,'position interpolation: '+posErr);
      assert.ok(heightErr<1,'height interpolation: '+heightErr);
      assert.ok(opacityErr<.01);assert.ok(blurErr<.15);
      const full=parseFloat(runwayFrame(e).filter.slice(5)),drag=parseFloat(runwayFrame(e,true).filter.slice(5));
      assert.ok(Math.abs(full-drag)*e.transform.scale<.131,'drag blur differs too much');
      animationChecks++;
    }
  }
}
assert.ok(maxSamples<160,'keyframe generation must stay bounded');
assert.deepEqual(runwayParticipants(4,5,5).sort(),[0,1,3,4]);
assert.deepEqual(runwayParticipants(0,1,5).sort(),[0,1,2,4]);
console.log('PASS: '+animationChecks+' mobile keyframe interpolation comparisons, max '+largestPositionError.toFixed(3)+'px position, '+largestHeightError.toFixed(3)+'px height, '+largestOpacityError.toFixed(4)+' opacity, '+largestBlurError.toFixed(3)+'px blur delta, '+maxSamples+' keyframes per model');

// Idle prewarm scheduling is independent from the visual renderer.
import {runwayWarmDelay} from '../src/runway.mjs';
const idle={pagePainted:true,visible:true,busy:false,inFlight:false,saveData:false,effectiveType:'4g',now:500,quietUntil:500};
assert.equal(runwayWarmDelay(idle),0);
assert.equal(runwayWarmDelay({...idle,now:100}),400);
for(const state of [{pagePainted:false},{visible:false},{busy:true},{inFlight:true},{saveData:true},{effectiveType:'2g'},{effectiveType:'slow-2g'}]){
  assert.equal(runwayWarmDelay({...idle,...state}),null);
}
console.log('PASS: runway background decode waits for paint, quiet time, visibility and single in-flight work; respects data saver');
