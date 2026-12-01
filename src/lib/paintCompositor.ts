import type { Lighting, Room, Shade } from '../types';
export interface PreparedRoom { width:number; height:number; original:ImageData; masks:Uint8ClampedArray[]; wallPixels:Uint32Array[] }
const cache=new Map<string,Promise<PreparedRoom>>();
function loadImage(url:string):Promise<HTMLImageElement> { return new Promise((resolve,reject)=>{ const i=new Image(); i.onload=()=>resolve(i); i.onerror=()=>reject(new Error('Could not load room asset: '+url)); i.src=url; }); }
export function makeCanvas(width:number,height:number) { const c=document.createElement('canvas'); c.width=width;c.height=height;return c; }
export function prepareRoom(room:Room) {
  if(!cache.has(room.id)) cache.set(room.id,(async()=>{
    const [image,...masks]=await Promise.all([room.imageUrl,...room.walls.map(w=>w.maskUrl)].map(loadImage));
    const width=image.naturalWidth,height=image.naturalHeight;
    const ctx=makeCanvas(width,height).getContext('2d',{willReadFrequently:true})!;
    ctx.drawImage(image,0,0);const original=ctx.getImageData(0,0,width,height);
    const alpha=masks.map(mask=>{
      if(mask.naturalWidth!==width||mask.naturalHeight!==height) throw new Error('Mask dimensions do not match photo');
      ctx.clearRect(0,0,width,height);ctx.drawImage(mask,0,0);
      const rgba=ctx.getImageData(0,0,width,height).data;
      return Uint8ClampedArray.from({length:width*height},(_,i)=>rgba[i*4+3]);
    });
    return {width,height,original,masks:alpha,wallPixels:alpha.map(a=>Uint32Array.from(a.reduce<number[]>((out,v,i)=>{if(v)out.push(i);return out;},[])))};
  })().catch(error=>{cache.delete(room.id);throw error;}));
  return cache.get(room.id)!;
}
export function hitTest(prepared:PreparedRoom,x:number,y:number) {
  if(x<0||y<0||x>=prepared.width||y>=prepared.height) return -1;
  return prepared.masks.findIndex(mask=>mask[Math.floor(y)*prepared.width+Math.floor(x)]>127);
}
const lights:Record<Lighting,[number,number,number]>={Morning:[1.035,1.015,.97],Afternoon:[1,1,1],Evening:[.96,.86,.73],Night:[.67,.72,.81]};
export function composePixels(prepared:PreparedRoom,room:Room,assignments:Record<string,string>,catalogue:Record<string,Shade>,lighting:Lighting,paint=true):ImageData {
  const out=new ImageData(new Uint8ClampedArray(prepared.original.data),prepared.width,prepared.height);
  const src=prepared.original.data,dst=out.data;
  if(paint) room.walls.forEach((wall,w)=>{
    const shade=catalogue[assignments[wall.id]];if(!shade)return;
    const rgb=[1,3,5].map(i=>parseInt(shade.hex.slice(i,i+2),16));
    for(const pixel of prepared.wallPixels[w]) {
      const i=pixel*4,alpha=prepared.masks[w][pixel]/255;
      // Neutralize the base wall's chroma, retaining its luminance gradients and surface texture.
      const luminance=.2126*src[i]+.7152*src[i+1]+.0722*src[i+2];
      const shading=luminance/wall.baseLuminance;
      for(let channel=0;channel<3;channel++) dst[i+channel]=src[i+channel]*(1-alpha)+Math.min(255,rgb[channel]*shading)*alpha;
    }
  });
  if(lighting!=='Afternoon') {const light=lights[lighting];for(let i=0;i<dst.length;i+=4)for(let c=0;c<3;c++)dst[i+c]*=light[c];}
  return out;
}
export function pixelsToCanvas(pixels:ImageData) {const c=makeCanvas(pixels.width,pixels.height);c.getContext('2d')!.putImageData(pixels,0,0);return c;}
