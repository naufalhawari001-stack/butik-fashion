// Shared projection: same geometry as the original perspective runway.
export function runwayDistance(index,progress,count){
  return ((index-progress+count/2)%count+count)%count-count/2;
}
export function runwayProjection(distance){
  const abs=Math.abs(distance);
  return {abs,scale:Math.max(.27,1/(1+abs*.48)),center:.5+Math.sign(distance)*(.40*(1-Math.exp(-abs*1.15))),foot:.91-.12*Math.min(abs,2),opacity:Math.max(0,Math.min(1,1-(abs-1)*1.1)),z:100-Math.round(abs*15)};
}
export function runwayTransform(projection,width,height,imageRatio=.5){
  const baseHeight=height*.83,baseWidth=baseHeight*.58;
  const actualWidth=Math.min(width*.88,baseWidth*projection.scale);
  // Fixed-size model layer + uniform transform preserve object-fit:contain,
  // including the narrowest screens, without changing layout every frame.
  const containedWidth=Math.min(baseWidth,baseHeight*(imageRatio>0?imageRatio:.5));
  const scale=Math.min(projection.scale,actualWidth/containedWidth);
  return {x:width*projection.center-baseWidth/2,y:height*projection.foot-baseHeight,scale,baseWidth,baseHeight};
}

// A snap uses the same exponential easing as the original requestAnimationFrame
// loop. Sample more densely near the start and near the stage's focal point;
// browser keyframes can interpolate the transforms without running JS per frame.
export function runwayMotion(from,to,speed){
  const distance=Math.abs(to-from);
  const duration=distance>.001?Math.log(distance/.001)*1000/speed:0;
  return {from,to,speed,duration};
}
export function runwayProgressAt(motion,elapsed){
  if(elapsed>=motion.duration)return motion.to;
  return motion.to+(motion.from-motion.to)*Math.exp(-Math.max(0,elapsed)*motion.speed/1000);
}
export function runwayMotionSamples(motion,fitBreakpoints=[]){
  if(!motion.duration)return [{offset:0,progress:motion.to},{offset:1,progress:motion.to}];
  const result=[{offset:0,progress:motion.from}];
  let elapsed=0;
  while(elapsed<motion.duration){
    const remaining=Math.abs(motion.to-runwayProgressAt(motion,elapsed));
    // Near fast movement use dense samples; at the barely visible tail avoid
    // creating hundreds of nearly identical frames on slower CMS speed settings.
    elapsed=Math.min(motion.duration,elapsed+Math.min(36,Math.max(3,30/(motion.speed*remaining))));
    result.push({offset:elapsed/motion.duration,progress:runwayProgressAt(motion,elapsed)});
  }
  // Insert exact crossing points where a model reaches center, changes layer
  // side or fades to zero. Without these, interpolation across the absolute
  // value/cyclic seam would briefly overshoot or reveal a wrapping silhouette.
  const low=Math.min(motion.from,motion.to),high=Math.max(motion.from,motion.to);
  const anchor=progress=>{
    if(progress<=low||progress>=high)return;
    const t=-Math.log((motion.to-progress)/(motion.to-motion.from))*1000/motion.speed;
    if(t>0&&t<motion.duration)result.push({offset:t/motion.duration,progress});
  };
  for(let i=Math.floor(low)-1;i<=Math.ceil(high)+1;i++){
    for(const fraction of [0,1/11,.5,10/11])anchor(i+fraction);
    for(const distance of fitBreakpoints){anchor(i-distance);anchor(i+distance)}
  }
  result.sort((a,b)=>a.offset-b.offset);
  return result.filter((x,i)=>i===0||x.offset-result[i-1].offset>1e-9||x.offset===1);
}
// Extra anchor where the original width cap starts/stops scaling a silhouette.
export function runwayFitBreakpoint(width,height,ratio){
  const baseHeight=height*.83,contained=Math.min(baseHeight*.58,baseHeight*(ratio>0?ratio:.5));
  const distance=(contained/(width*.88)-1)/.48;
  return distance>0&&distance<1+1/1.1?distance:null;
}
export function runwayParticipants(from,to,count){
  const low=Math.min(from,to),high=Math.max(from,to),indices=new Set();
  // The original opacity is zero at distance >= 1+1/1.1.
  const radius=1+1/1.1;
  for(let i=Math.floor(low-radius);i<=Math.ceil(high+radius);i++){
    if(i>low-radius&&i<high+radius)indices.add(((i%count)+count)%count);
  }
  return [...indices];
}
export function runwayPose(index,progress,count,width,height,ratio,blur){
  const projection=runwayProjection(runwayDistance(index,progress,count));
  const transform=runwayTransform(projection,width,height,ratio);
  const screenBlur=projection.abs*projection.abs*blur;
  return {projection,transform,screenBlur};
}
export function runwayFrame(pose,quantize=false){
  const {projection:g,transform:t}=pose;
  // Only during live mobile drag: round the layer radius to a quarter
  // pixel. The maximum difference is 0.125px, and resting poses stay exact.
  const radius=pose.screenBlur/Math.max(t.scale,.01);
  const b=quantize?Math.round(radius*4)/4:radius;
  return {transform:'translate3d('+t.x.toFixed(3)+'px,'+t.y.toFixed(3)+'px,0) scale('+t.scale.toFixed(5)+')',opacity:String(g.opacity),filter:'blur('+b.toFixed(2)+'px)'};
}

// Background image decoding must not compete with first paint or a gesture.
// A positive result is the remaining quiet time; null means wait for a
// readiness/visibility/animation/decode completion event before trying again.
export function runwayWarmDelay({pagePainted,visible,busy,inFlight,saveData,effectiveType,now,quietUntil}){
  if(!pagePainted||!visible||busy||inFlight||saveData||/2g/.test(effectiveType||''))return null;
  return Math.max(0,Math.ceil(quietUntil-now));
}
