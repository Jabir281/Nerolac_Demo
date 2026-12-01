import { useEffect,useRef,useState } from 'react';
import type { Lighting,Room } from '../types';
import { shadeById } from '../data/shades';
import { composePixels,hitTest,pixelsToCanvas,prepareRoom, type PreparedRoom } from '../lib/paintCompositor';
import { coverTransform,imagePoint } from '../lib/imageGeometry';
export type DebugMode='off'|'overlay'|'alpha';
interface Props {room:Room;assignments:Record<string,string>;lighting:Lighting;compare:boolean;position:number;onSelect:(index:number)=>void;onReady:(ready:boolean)=>void;debug:DebugMode;selected:number}
export function RoomCanvas({room,assignments,lighting,compare,position,onSelect,onReady,debug,selected}:Props) {
  const ref=useRef<HTMLCanvasElement>(null);const [prepared,setPrepared]=useState<PreparedRoom|null>(null);const [error,setError]=useState('');const [hover,setHover]=useState(-1);
  const [size,setSize]=useState({width:0,height:0});const readyRef=useRef(onReady);readyRef.current=onReady;
  // Narrow viewports follow the selected wall so it cannot disappear outside the crop.
  const focusX=size.width<768?({living:[.72,.17],bedroom:[.64,.28],dining:[.87,.06]}[room.id][selected]):.5;
  useEffect(()=>{let active=true;setPrepared(null);setError('');setHover(-1);readyRef.current(false);prepareRoom(room).then(p=>{if(active)setPrepared(p);}).catch(e=>{if(active)setError(String(e.message));});return()=>{active=false;};},[room]);
  useEffect(()=>{const observer=new ResizeObserver(entries=>{const r=entries[0].contentRect;setSize({width:r.width,height:r.height});});observer.observe(ref.current!);return()=>observer.disconnect();},[]);
  const [layers,setLayers]=useState<{paint:HTMLCanvasElement;original:HTMLCanvasElement}|null>(null);
  useEffect(()=>{if(!prepared){setLayers(null);return;}const start=performance.now();setLayers({paint:pixelsToCanvas(composePixels(prepared,room,assignments,shadeById,lighting)),original:pixelsToCanvas(composePixels(prepared,room,assignments,shadeById,lighting,false))});ref.current!.dataset.renderMs=(performance.now()-start).toFixed(1);},[prepared,room,assignments,lighting]);
  useEffect(()=>{
    if(!prepared||!layers||!size.width)return;
    const canvas=ref.current!,dpr=Math.min(window.devicePixelRatio||1,2),ctx=canvas.getContext('2d')!;
    canvas.width=Math.round(size.width*dpr);canvas.height=Math.round(size.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    const t=coverTransform(prepared.width,prepared.height,size.width,size.height,focusX);
    canvas.dataset.offsetX=String(t.x);canvas.dataset.offsetY=String(t.y);canvas.dataset.scale=String(t.scale);
    const draw=(image:HTMLCanvasElement)=>ctx.drawImage(image,t.x,t.y,prepared.width*t.scale,prepared.height*t.scale);
    draw(layers.paint);
    if(compare){ctx.save();ctx.beginPath();ctx.rect(0,0,size.width*position/100,size.height);ctx.clip();draw(layers.original);ctx.restore();}
    // Mask fills are diagnostic views only. Hover feedback is cursor-only: neither
    // pointer movement nor the introductory hint may tint the displayed paint.
    if(debug!=='off'){
      const overlay=new ImageData(prepared.width,prepared.height);const colours=[[228,0,70],[0,158,167]];
      prepared.masks.forEach((mask,w)=>{if(debug==='alpha'&&w!==selected)return;for(const p of prepared.wallPixels[w]){const i=p*4;const rgb=debug==='alpha'?[255,255,255]:colours[w%2];overlay.data[i]=rgb[0];overlay.data[i+1]=rgb[1];overlay.data[i+2]=rgb[2];overlay.data[i+3]=debug==='alpha'?(mask[p]>127?255:0):mask[p]*.45;}});
      if(debug==='alpha'){ctx.fillStyle='#000';ctx.fillRect(0,0,size.width,size.height);}draw(pixelsToCanvas(overlay));
    }
    canvas.dataset.ready='true';readyRef.current(true);
  },[prepared,layers,size,compare,position,debug,selected,focusX]);
  const pick=(e:React.PointerEvent)=>{if(!prepared||compare)return -1;const r=ref.current!.getBoundingClientRect();const p=imagePoint(e.clientX-r.left,e.clientY-r.top,prepared.width,prepared.height,r.width,r.height,focusX);return hitTest(prepared,p.x,p.y);};
  return <><canvas ref={ref} className="room-canvas" aria-label={`${room.name}. Select a wall in the image, or use the wall selector below.`} role="img" onPointerMove={e=>setHover(pick(e))} onPointerLeave={()=>setHover(-1)} onPointerDown={e=>{const w=pick(e);if(w>=0)onSelect(w);}} style={{cursor:hover>=0&&!compare?'pointer':'default'}}/>{(!layers||error)&&<div className="scene-message" role="status">{error||'Preparing your room…'}{error&&<button onClick={()=>location.reload()}>Try again</button>}</div>}</>;
}
