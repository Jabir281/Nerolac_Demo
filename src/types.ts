export type RoomId = 'living' | 'bedroom' | 'dining';
export type Lighting = 'Morning' | 'Afternoon' | 'Evening' | 'Night';
export interface Shade { id:string; name:string; hex:string; family:string; verified:boolean; officialCode?:string; sourceUrl?:string }
export interface WallRegion { id:string; label:string; maskUrl:string; baseLuminance:number }
export interface Room { id:RoomId; name:string; description:string; imageUrl:string; walls:WallRegion[]; defaults:Record<string,string>; credit:string; sourceUrl:string }
export interface SavedLook { id:string; roomId:RoomId; shades:Record<string,string>; lighting:Lighting; name:string; timestamp:string }
export type RoomAssignments = Record<RoomId,Record<string,string>>;
