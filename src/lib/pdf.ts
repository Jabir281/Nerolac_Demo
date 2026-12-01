import type { Lighting,Room } from '../types';
import { shadeById } from '../data/shades';
import { composePixels,pixelsToCanvas,prepareRoom } from './paintCompositor';
export async function exportProposal(room:Room,assignments:Record<string,string>,lighting:Lighting){
  const [{jsPDF},prepared]=await Promise.all([import('jspdf'),prepareRoom(room)]);
  const pdf=new jsPDF({unit:'mm',format:'a4',compress:true});
  pdf.setProperties({title:`${room.name} - Colour proposal`,subject:'Indicative colour visualisation',creator:'Colour Visualiser prototype'});
  pdf.setFillColor('#BE003B');pdf.rect(0,0,210,3,'F');
  pdf.setTextColor('#242629');pdf.setFont('helvetica','bold');pdf.setFontSize(23);pdf.text('Your colour proposal',16,24);
  pdf.setFont('helvetica','normal');pdf.setFontSize(10);pdf.setTextColor('#64666A');
  pdf.text('Kansai Nerolac shade selection | Independent prototype',16,32);
  pdf.text(`${room.name}  /  ${lighting} lighting`,16,42);
  pdf.text(new Date().toLocaleDateString('en-GB'),194,42,{align:'right'});
  const image=pixelsToCanvas(composePixels(prepared,room,assignments,shadeById,lighting));
  const imageHeight=178*prepared.height/prepared.width;
  pdf.addImage(image.toDataURL('image/jpeg',.93),'JPEG',16,49,178,imageHeight);
  let y=49+imageHeight+14;
  pdf.setFont('helvetica','bold');pdf.setTextColor('#242629');pdf.setFontSize(13);pdf.text('Selected wall colours',16,y);y+=8;
  for(const wall of room.walls){
    const s=shadeById[assignments[wall.id]];
    pdf.setFillColor(s.hex);pdf.roundedRect(16,y,10,10,1,1,'F');
    pdf.setFont('helvetica','bold');pdf.setFontSize(10);pdf.text(wall.label,31,y+3.5);
    pdf.setFont('helvetica','normal');pdf.text(`${s.name}${s.verified?' - '+s.officialCode:' (illustrative test colour)'}`,31,y+9);
    if(s.sourceUrl){pdf.setFontSize(7);pdf.setTextColor('#64666A');pdf.textWithLink('Official shade reference',31,y+14,{url:s.sourceUrl});pdf.setTextColor('#242629');}
    y+=23;
  }
  pdf.setFontSize(9);pdf.setTextColor('#64666A');
  const note='Visualisation only. Screen colours, texture and simulated lighting are indicative, not a real-world paint guarantee. Confirm shades with a physical Nerolac shade card or painted sample. Precomputed masks; no automatic room detection.';
  pdf.text(pdf.splitTextToSize(note,178),16,Math.max(y+4,253));
  pdf.setFontSize(7);pdf.text(`Photography: ${room.credit}. No endorsement implied.`,16,286);
  pdf.save(`colour-proposal-${room.id}.pdf`);
}
