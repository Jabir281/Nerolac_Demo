import type { SavedLook } from '../types';
import { rooms } from '../data/rooms';
import { shadeById } from '../data/shades';
export const STORAGE_KEY='nerolac-looks-v1';
export function readLooks():SavedLook[] {
  try {
    const raw:unknown=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');
    if(!Array.isArray(raw))return [];
    return raw.filter((look):look is SavedLook=>{
      if(!look||typeof look!=='object')return false;
      const room=rooms.find(r=>r.id===look.roomId);
      return !!room&&typeof look.id==='string'&&typeof look.name==='string'&&typeof look.timestamp==='string'&&['Morning','Afternoon','Evening','Night'].includes(look.lighting)&&look.shades&&room.walls.every(w=>typeof look.shades[w.id]==='string'&&Object.hasOwn(shadeById,look.shades[w.id]));
    }).slice(0,100);
  } catch {return [];}
}
export function persistLooks(looks:SavedLook[]) { localStorage.setItem(STORAGE_KEY,JSON.stringify(looks)); }
