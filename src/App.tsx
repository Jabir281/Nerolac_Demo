import { useCallback,useEffect,useRef,useState } from 'react';
import { Bookmark, Check, FileDown, LayoutGrid, SlidersHorizontal, Trash2, X, Info } from 'lucide-react';
import type { Lighting,RoomId,RoomAssignments,SavedLook } from './types';
import { rooms } from './data/rooms';
import { shadeById } from './data/shades';
import { RoomCanvas, type DebugMode } from './components/RoomCanvas';
import { EditingControls } from './components/EditingControls';
import { Modal } from './components/Modal';
import { persistLooks,readLooks } from './lib/storage';
import { exportProposal } from './lib/pdf';

const initialAssignments=Object.fromEntries(rooms.map(r=>[r.id,{...r.defaults}])) as RoomAssignments;
export function App(){
  const [roomId,setRoomId]=useState<RoomId>('living');const [selected,setSelected]=useState(0);
  const [assignments,setAssignments]=useState<RoomAssignments>(initialAssignments);
  const [lighting,setLighting]=useState<Lighting>('Afternoon');const [compare,setCompare]=useState(false);const [position,setPosition]=useState(50);
  const [modal,setModal]=useState<'gallery'|'saved'|'info'|null>(null);
  const [looks,setLooks]=useState<SavedLook[]>(readLooks);const [lookName,setLookName]=useState('');
  const [ready,setReady]=useState(false);const [exporting,setExporting]=useState(false);const [notice,setNotice]=useState('');
  const [guide,setGuide]=useState(true);const seen=useRef(new Set<string>());
  const debugEnabled=import.meta.env.DEV&&new URLSearchParams(location.search).has('debug');const [debug,setDebug]=useState<DebugMode>('off');
  const room=rooms.find(r=>r.id===roomId)!;const wall=room.walls[selected];const value=assignments[roomId][wall.id];const shade=shadeById[value];
  const onReady=useCallback((state:boolean)=>setReady(state),[]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(t);},[notice]);
  useEffect(()=>{if(!ready||seen.current.has(roomId)){setGuide(false);return;}setGuide(true);seen.current.add(roomId);const t=setTimeout(()=>setGuide(false),4800);return()=>clearTimeout(t);},[roomId,ready]);
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){setCompare(false);}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[]);
  const selectWall=(index:number)=>{setSelected(index);setGuide(false);};
  const paint=(id:string)=>setAssignments(prev=>({...prev,[roomId]:{...prev[roomId],[wall.id]:id}}));
  const all=(id:string)=>{setAssignments(prev=>({...prev,[roomId]:Object.fromEntries(room.walls.map(w=>[w.id,id]))}));setNotice(`${shadeById[id].name} applied to all walls`);};
  const changeRoom=(id:RoomId)=>{if(id!==roomId)setReady(false);setRoomId(id);setSelected(0);setModal(null);setCompare(false);};
  const store=(next:SavedLook[])=>{try{persistLooks(next);setLooks(next);return true;}catch{setNotice('Could not save on this device. Browser storage may be full or unavailable.');return false;}};
  const save=()=>{if(looks.length>=100){setNotice('Your library has 100 looks. Delete one before saving another.');return;}const look:SavedLook={id:crypto.randomUUID(),roomId,shades:{...assignments[roomId]},lighting,name:lookName.trim()||`${room.name} ${looks.length+1}`,timestamp:new Date().toISOString()};if(store([look,...looks])){setLookName('');setNotice('Look saved on this device');}};
  const reopen=(look:SavedLook)=>{changeRoom(look.roomId);setAssignments(prev=>({...prev,[look.roomId]:{...look.shades}}));setLighting(look.lighting);setNotice(`Opened ${look.name}`);};
  const download=async()=>{setExporting(true);try{await exportProposal(room,{...assignments[roomId]},lighting);setNotice('Your colour proposal PDF is ready');}catch{setNotice('PDF export failed. Please try again.');}finally{setExporting(false);}};
  return <div className="app-shell">
    <header className="topbar">
      <div className="identity"><a className="brand-logo" href="/" aria-label="Nerolac — Back to homepage"><img src="/brand/Nerolac%20Logo.png" alt="" width="203" height="49"/></a><span className="current-room">{room.name}</span></div>
      <nav aria-label="Visualiser actions" className="header-actions">
        <button onClick={()=>{setModal('gallery');}} aria-label="Change Room"><LayoutGrid/><span>Change Room</span></button>
        <button onClick={()=>{setModal('saved');}} aria-label="Saved Looks"><Bookmark/><span>Saved Looks</span></button>
        <button disabled={!ready} aria-label="Compare" aria-pressed={compare} onClick={()=>{setCompare(!compare);setGuide(false);}}><SlidersHorizontal/><span>Compare</span></button>
        <button className="primary" disabled={!ready||exporting} onClick={download} aria-label="Export"><FileDown/><span>{exporting?'Exporting…':'Export'}</span></button>
      </nav>
    </header>
    <main className="scene" aria-label="Colour visualiser">
      <RoomCanvas room={room} assignments={assignments[roomId]} lighting={lighting} compare={compare} position={position} onSelect={selectWall} onReady={onReady} debug={debug} selected={selected}/>
      {guide&&ready&&!compare&&<div className="guide" role="status">Select a wall to explore colours<button className="icon-button" onClick={()=>setGuide(false)} aria-label="Dismiss wall guide"><X size={15}/></button></div>}
      {compare&&<div className="comparison"><span className="before-tag">Before</span><span className="after-tag">After</span><div className="compare-line" style={{left:`${position}%`}}/><input type="range" min="0" max="100" value={position} aria-label="Before and after comparison" aria-valuetext={`${position}% original room`} onChange={e=>setPosition(Number(e.target.value))}/><button className="compare-close" onClick={()=>setCompare(false)}>Close comparison <X size={16}/></button></div>}
      {debugEnabled&&<div className="debug-controls"><label>Mask QA<select aria-label="Mask debug mode" value={debug} onChange={e=>setDebug(e.target.value as DebugMode)}><option value="off">Off</option><option value="overlay">Coloured overlay</option><option value="alpha">Hard alpha · selected wall</option></select></label><span>Test colours are available in Browse Colours.</span></div>}
      <EditingControls room={room} selected={selected} shade={shade} selectWall={selectWall} paint={paint} paintAll={all} lighting={lighting} setLighting={setLighting} debug={debugEnabled}/>
      <button className="about-button" onClick={()=>setModal('info')} aria-label="About this visualisation"><Info size={15}/></button>
      {notice&&<div className="toast" role="status">{notice}</div>}
    </main>
    {modal==='gallery'&&<Modal title="Select a room to preview" eyebrow="Curated interiors" wide close={()=>setModal(null)}><div className="room-grid">{rooms.map(r=><button className="room-card" key={r.id} aria-current={r.id===roomId?'true':undefined} onClick={()=>changeRoom(r.id)}><div className="room-photo"><img src={r.imageUrl} alt={`${r.name} with two paintable walls`}/>{r.id===roomId?<span className="room-badge"><Check size={14}/>Current room</span>:<span className="open-room">Open room</span>}</div><div className="room-caption"><h2>{r.name}</h2><div className="applied-dots" aria-label="Applied shades">{r.walls.map(w=><span key={w.id} style={{background:shadeById[assignments[r.id][w.id]].hex}}/>)}</div></div><p>2 paintable walls · {r.description}</p></button>)}</div><footer className="gallery-footer"><p>Sample interiors use precomputed wall masks for instant colour previews.</p><button disabled>Upload your own room — coming later</button></footer></Modal>}
    {modal==='saved'&&<Modal title="Your saved looks" eyebrow="Keep a combination" close={()=>setModal(null)}><p className="muted">Saved in this browser, on this device.</p><form className="save-form" onSubmit={e=>{e.preventDefault();save();}}><label htmlFor="look-name">Name this look</label><div><input id="look-name" maxLength={80} value={lookName} onChange={e=>setLookName(e.target.value)} placeholder={`${room.name} ${looks.length+1}`}/><button className="primary" disabled={!ready}>Save look</button></div></form><div className="saved-list">{!looks.length&&<p className="empty">No saved looks yet. Save the colours you’re exploring.</p>}{looks.map(look=><div className="saved-look" key={look.id}><button className="reopen-look" onClick={()=>reopen(look)}><div className="look-colours">{Object.values(look.shades).map((s,i)=><span key={i} style={{background:shadeById[s].hex}}/>)}</div><div><strong>{look.name}</strong><span>{rooms.find(r=>r.id===look.roomId)!.name} · {look.lighting}</span></div></button><button className="icon-button" aria-label={`Delete ${look.name}`} onClick={()=>{if(store(looks.filter(l=>l.id!==look.id)))setNotice('Look deleted');}}><Trash2 size={17}/></button></div>)}</div></Modal>}
    {modal==='info'&&<Modal title="About this preview" close={()=>setModal(null)}><div className="about-copy"><p>Explore 30 shades verified against the official Nerolac colour catalogue. On-screen colours and lighting are indicative. Always check a physical shade card or painted sample.</p><p>Each sample uses two prepared wall masks. This prototype does not automatically detect walls or accept personal photos.</p><p>Photography is substituted from licensed sources. {room.name}: <a href={room.sourceUrl} target="_blank" rel="noreferrer">{room.credit}</a>.</p><p>This is an independent prototype. Official logo and imagery reuse permission has not been established.</p><a href="https://www.nerolac.com/colour-catalogue" target="_blank" rel="noreferrer">Visit Nerolac’s colour catalogue</a></div></Modal>}
  </div>;
}
