import type {Room} from '../types';
const walls=(room:string,labels:string[],bases:number[])=>labels.map((label,i)=>({id:`wall-${i+1}`,label,maskUrl:`/rooms/${room}/wall-${i+1}.png`,baseLuminance:bases[i]}));
export const rooms:Room[]=[
  {id:'living',name:'Living Room',description:'Textured walls & soft daylight',imageUrl:'/rooms/living/original.webp',walls:walls('living',['Wall 1 · Accent','Wall 2 · Staircase'],[205,182]),defaults:{'wall-1':'burnished-green','wall-2':'crisp'},credit:'tommao wang / Unsplash',sourceUrl:'https://unsplash.com/photos/bc5D4xrShPQ'},
  {id:'bedroom',name:'Bedroom',description:'Quiet neutrals & morning light',imageUrl:'/rooms/bedroom/original.webp',walls:walls('bedroom',['Wall 1 · Picture wall','Wall 2 · Wardrobe-side'],[208,198]),defaults:{'wall-1':'cornerstone','wall-2':'light-sky'},credit:'Jean van der Meulen / Pexels',sourceUrl:'https://www.pexels.com/photo/photo-of-bedroom-1454806/'},
  {id:'dining',name:'Dining Room',description:'Gallery wall & open-plan dining',imageUrl:'/rooms/dining/original.webp',walls:walls('dining',['Wall 1 · Gallery','Wall 2 · Entrance'],[213,188]),defaults:{'wall-1':'crisp','wall-2':'cornerstone'},credit:'Point3D Commercial Imaging Ltd. / Unsplash',sourceUrl:'https://unsplash.com/photos/z4HikYu65rU'}
];
