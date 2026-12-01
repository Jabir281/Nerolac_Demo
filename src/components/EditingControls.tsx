import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ChevronsUpDown, Moon, Palette as PaletteIcon, Pencil, Plus, SlidersHorizontal, Sun, Sunrise, Sunset } from 'lucide-react';
import type { Lighting, Room, Shade } from '../types';
import { shadeById, shades, testShades } from '../data/shades';
import { Palette } from './Palette';

const key='nerolac-palette-v1';
const presets=[{name:'Morning',icon:Sunrise},{name:'Afternoon',icon:Sun},{name:'Evening',icon:Sunset},{name:'Night',icon:Moon}] as const;
function readSlots(): (string|null)[] {
  try { const saved:unknown=JSON.parse(localStorage.getItem(key)||'null');
    return Array.from({length:6},(_,i)=>Array.isArray(saved)&&typeof saved[i]==='string'&&shades.some(s=>s.id===saved[i])?saved[i]:null);
  } catch { return Array(6).fill(null); }
}
export function EditingControls({room,selected,shade,selectWall,paint,paintAll,lighting,setLighting,debug}:{room:Room;selected:number;shade:Shade;selectWall:(index:number)=>void;paint:(id:string)=>void;paintAll:(id:string)=>void;lighting:Lighting;setLighting:(mode:Lighting)=>void;debug:boolean}) {
  const [slots,setSlots]=useState(readSlots),[active,setActive]=useState<number|null>(null);
  const [edits,setEdits]=useState(false),[lights,setLights]=useState(false),[browse,setBrowse]=useState(false);
  const [target,setTarget]=useState<number|null>(null),[chosen,setChosen]=useState(''),[error,setError]=useState('');
  const editButton=useRef<HTMLButtonElement>(null),closeButton=useRef<HTMLButtonElement>(null),lightButton=useRef<HTMLButtonElement>(null);
  const restoreEditFocus=useRef(false);
  const closeBrowse=()=>{setBrowse(false);document.getElementById('browse-button')?.focus();};
  const closeEdits=()=>{restoreEditFocus.current=true;setEdits(false);setBrowse(false);};
  useEffect(()=>{if(edits)closeButton.current?.focus();else if(restoreEditFocus.current){editButton.current?.focus();restoreEditFocus.current=false;}},[edits]);
  useEffect(()=>{const escape=(event:KeyboardEvent)=>{if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(browse){setBrowse(false);document.getElementById('browse-button')?.focus();}
    else if(edits){closeEdits();}
    else if(lights){setLights(false);lightButton.current?.focus();}
  };window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[browse,edits,lights]);
  useEffect(()=>{setBrowse(false);},[room.id]);
  const openBrowse=(index?:number)=>{setTarget(index??(slots.indexOf(null)<0?null:slots.indexOf(null)));setChosen('');setBrowse(true);};
  const collect=(id:string)=>{if(target===null||![...shades,...(debug?testShades:[])].some(s=>s.id===id))return;
    const next=slots.map((s,i)=>i===target?id:s);setSlots(next);if(active===target)setActive(null);setChosen(id);
    try{localStorage.setItem(key,JSON.stringify(next));setError('');}catch{setError('Colours are available for this visit; browser storage is unavailable.');}
    setTarget(next.indexOf(null)<0?null:next.indexOf(null));
  };
  return <div className="controls floating-controls">
    <div className={`lighting-wrap circular-lighting ${lights?'is-open':''}`}>
      <div id="lighting-options" className="lighting-orbit" inert={!lights} aria-hidden={!lights}>
        <div className="lighting" role="group" aria-label="Lighting presets">{presets.map(({name,icon:Icon})=><button key={name} className={`mode-${name.toLowerCase()}`} onClick={()=>setLighting(name)} aria-pressed={lighting===name}><Icon size={16}/><span>{name}</span></button>)}</div>
        <span className="lighting-note">Approximate lighting preview</span>
      </div>
      <button ref={lightButton} className="floating-toggle lighting-toggle" aria-expanded={lights} aria-controls="lighting-options" onClick={()=>{setLights(!lights);if(!lights){setEdits(false);setBrowse(false);}}}><Sun size={17}/>Lighting</button>
    </div>
    <div className={`dock-wrap edits-wrap ${edits?'is-open':''}`}>
      <div id="editing-options" className="editing-options" inert={!edits} aria-hidden={!edits}>
        {browse&&<Palette value={chosen} onChange={collect} close={closeBrowse} debug={debug} target={target} slots={slots} onTarget={setTarget}/>}
        <div className="toolbar-surface">
        <section className="colour-dock" aria-label="Colour dock" tabIndex={edits?0:-1}>
          <div className="wall-control" title={`${shade.name} ${shade.officialCode||''}`}><div className="wall-selector"><span className="colour-dot" style={{background:shade.hex}}/><select aria-label="Selected wall" value={selected} onChange={e=>selectWall(Number(e.target.value))}>{room.walls.map((w,i)=><option value={i} key={w.id}>{w.label}</option>)}</select><ChevronsUpDown size={14}/></div>
          <div className="current-shade" aria-live="polite"><strong>{shade.name}</strong><span>{shade.verified?shade.officialCode:'Illustrative test'}</span></div></div>
          <div className="quick-swatches" role="group" aria-label="Quick colour swatches">{slots.map((id,i)=><div className="colour-slot" key={i}>
            <button aria-label={id?shadeById[id].name:`Add colour to slot ${i+1}`} aria-pressed={id?active===i:undefined} title={id?`${shadeById[id].name} ${shadeById[id].officialCode||''}`:`Add colour to slot ${i+1}`} onClick={()=>{if(id){paint(id);setActive(i);}else openBrowse(i);}}><span className={id?'':'empty-slot'} style={id?{background:shadeById[id].hex}:undefined}>{id?(active===i&&<Check size={14}/>):<Plus size={13}/>}</span></button>
            {id&&<button className="replace-slot" aria-label={`Replace slot ${i+1}: ${shadeById[id].name}`} title={`Replace slot ${i+1}`} onClick={()=>openBrowse(i)}><Pencil size={12}/></button>}
          </div>)}</div>
          <button className="all-button" disabled={active===null} onClick={()=>{if(active!==null&&slots[active])paintAll(slots[active]!);}}>Apply to all walls</button>
          <button className="browse-button" id="browse-button" aria-expanded={browse} aria-controls="palette" onClick={()=>browse?closeBrowse():openBrowse()}><PaletteIcon size={17}/><span>Browse Colours</span></button>
        </section>
        <button ref={closeButton} className="close-edits" aria-label="Close edits" onClick={closeEdits}><ChevronRight size={19}/></button>
        </div>
        {error&&<p className="palette-error" role="status">{error}</p>}
      </div>
      <button ref={editButton} className="floating-toggle edits-toggle" inert={edits} aria-hidden={edits} aria-expanded={edits} aria-controls="editing-options" onClick={()=>{setEdits(true);setLights(false);}}><SlidersHorizontal size={17}/>Edits</button>
    </div>
  </div>;
}
