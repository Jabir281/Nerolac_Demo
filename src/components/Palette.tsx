import { useMemo,useState,useEffect,useRef } from 'react';
import { Check, Search, X,ExternalLink } from 'lucide-react';
import { shades,shadeById,testShades } from '../data/shades';
export function Palette({value,onChange,close,debug,target,slots,onTarget}:{value:string;onChange:(id:string)=>void;close:()=>void;debug:boolean;target:number|null;slots:(string|null)[];onTarget:(index:number)=>void}){
  const [query,setQuery]=useState('');const [family,setFamily]=useState('All');const ref=useRef<HTMLInputElement>(null);
  useEffect(()=>{ref.current?.focus();},[]);
  const all=debug?[...shades,...testShades]:shades;
  const filtered=useMemo(()=>all.filter(s=>(family==='All'||s.family===family)&&`${s.name} ${s.officialCode||''}`.toLowerCase().includes(query.toLowerCase())),[all,family,query]);
  const active=shadeById[value];
  return <section id="palette" className="palette" aria-label="Browse colours" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close();document.getElementById('browse-button')?.focus();}}}>
    <div className="palette-heading"><h2>Nerolac curated shades</h2><button className="icon-button" aria-label="Close colours" onClick={close}><X size={17}/></button></div>
    <p className="collection-hint">{target===null?'Palette full. Choose a slot to replace.':`${slots[target]?'Replace':'Add to'} slot ${target+1}. Click a swatch in Edits to paint.`}</p>
    {target===null&&<label className="replacement-choice">Replace slot<select aria-label="Choose slot to replace" value="" onChange={e=>onTarget(Number(e.target.value))}><option value="" disabled>Select a slot</option>{slots.map((id,i)=><option key={i} value={i}>{i+1}: {id?shadeById[id].name:'Empty'}</option>)}</select></label>}
    <label className="search"><Search size={16}/><input ref={ref} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by shade or code" aria-label="Search shades"/></label>
    <div className="families" aria-label="Colour families">{['All',...new Set(all.map(s=>s.family))].map(f=><button key={f} aria-pressed={family===f} onClick={()=>setFamily(f)}>{f}</button>)}</div>
    <div className="shade-grid">{filtered.map(s=><button className="shade-tile" disabled={target===null} key={s.id} onClick={()=>onChange(s.id)} aria-label={`${s.name}${s.officialCode?' '+s.officialCode:''}`} aria-pressed={s.id===value}><span className="shade-chip" style={{background:s.hex}}>{value===s.id&&<Check size={18}/>}</span><span>{s.name}</span><small>{s.verified?s.officialCode:'Illustrative test'}</small></button>)}{!filtered.length&&<p className="empty">No matching shades. Try another name or code.</p>}</div>
    {active&&<div className="palette-footer" aria-live="polite"><div><span>Collected {active.name}</span>{active.sourceUrl&&<a href={active.sourceUrl} target="_blank" rel="noreferrer">Official shade <ExternalLink size={12}/></a>}</div></div>}
    <p className="fine-print">Screen colours are indicative. Confirm with a physical shade card.</p>
  </section>;
}
