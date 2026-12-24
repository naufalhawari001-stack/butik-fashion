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
