export function coverTransform(imageWidth:number,imageHeight:number,width:number,height:number,focusX=.5) {
  const scale=Math.max(width/imageWidth,height/imageHeight);
  return {scale,x:Math.min(0,Math.max(width-imageWidth*scale,width/2-imageWidth*scale*focusX)),y:(height-imageHeight*scale)/2};
}
export function imagePoint(x:number,y:number,imageWidth:number,imageHeight:number,width:number,height:number,focusX=.5) {
  const t=coverTransform(imageWidth,imageHeight,width,height,focusX);
  return {x:Math.floor((x-t.x)/t.scale),y:Math.floor((y-t.y)/t.scale)};
}
