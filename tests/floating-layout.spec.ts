import {test,expect,type Page} from '@playwright/test';
import fs from 'node:fs';
const out='qa/floating-controls';fs.mkdirSync(out,{recursive:true});
const sizes=[[1440,900],[1280,720],[390,844],[360,780]];
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function frame(page:Page){await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));return page.locator('canvas').evaluate((c:HTMLCanvasElement)=>c.toDataURL());}
async function sampleOnClick(page:Page,selector:string){
 await page.locator(selector).evaluate(element=>element.addEventListener('click',()=>{
  const samples:any[]=[];(window as any).__toolbarMotion=samples;const start=performance.now();
  function sample(){const element=document.querySelector('.toolbar-surface')!,rect=element.getBoundingClientRect(),style=getComputedStyle(element),clip=style.clipPath;
   const calc=clip.match(/calc\(([\d.]+)% - ([\d.]+)px\)/);const parts=clip.replace('inset(','').split(' round')[0].replace(')','').split(/\s+/).map(parseFloat);
   const inset=calc?rect.width*Number(calc[1])/100-Number(calc[2]):parts.length===4?parts[3]:parts[1]||parts[0]||0;
   samples.push({right:rect.right,centreY:rect.y+rect.height/2,left:rect.left+inset,clip,opacity:Number(style.opacity)});
   if(performance.now()-start<400)requestAnimationFrame(sample);
  }requestAnimationFrame(sample);
 },{once:true}));
}
for(const [width,height] of sizes)test(`anchored horizontal toolbar and smaller lighting ${width}x${height}`,async({page})=>{
 await page.setViewportSize({width,height});await page.addInitScript(()=>localStorage.setItem('nerolac-palette-v1',JSON.stringify(['burnished-green','crisp','haystack','irish-green','light-sky','royalty-blue'])));
 await page.goto('/visualiser');await expect(button(page,'Export')).toBeEnabled();const guide=button(page,'Dismiss wall guide');if(await guide.isVisible())await guide.click();
 const edge=width<768?12:24,base=height-(width<768?18:24)-24;
 const edits=(await button(page,'Edits').boundingBox())!,lighting=(await button(page,'Lighting').boundingBox())!;
 expect(lighting.x).toBe(edge);expect(lighting.width).toBe(88);expect(lighting.height).toBe(width<768?44:36);
 expect(Math.abs(edits.x+edits.width-(width-edge))).toBeLessThan(.5);expect(edits.height).toBe(48);
 for(const b of [edits,lighting])expect(Math.abs(b.y+b.height/2-base)).toBeLessThan(.5);
 await page.screenshot({path:`${out}/position-collapsed-${width}.png`,animations:'disabled'});const original=await frame(page);
 await sampleOnClick(page,'.edits-toggle');await button(page,'Edits').click();await page.waitForTimeout(430);
 const opening=await page.evaluate(()=>(window as any).__toolbarMotion);
 expect(opening.some((s:any)=>s.opacity>0&&s.opacity<1)).toBe(true);expect(opening[0].left-opening.at(-1).left).toBeGreaterThan(50);
 for(const s of opening){expect(Math.abs(s.right-(width-edge))).toBeLessThan(.5);expect(Math.abs(s.centreY-base)).toBeLessThan(.5);}
 const toolbar=(await page.locator('.toolbar-surface').boundingBox())!,close=(await button(page,'Close edits').boundingBox())!;
 expect(toolbar.height).toBe(48);expect(toolbar.x).toBeGreaterThanOrEqual(lighting.x+lighting.width+12);expect(toolbar.y+toolbar.height).toBe(height-(width<768?18:24));
 expect(close.x+close.width).toBeGreaterThan(toolbar.x+toolbar.width-10);expect(close.width).toBeGreaterThanOrEqual(44);expect(close.height).toBeGreaterThanOrEqual(44);
 const controls=await page.locator('.wall-selector, .colour-slot>button:not(.replace-slot), .all-button, .browse-button').evaluateAll(elements=>elements.map(e=>{const r=e.getBoundingClientRect();return {y:r.y,bottom:r.bottom,height:r.height};}));
 for(const b of controls){expect(b.height).toBeGreaterThanOrEqual(44);expect(b.y).toBeGreaterThanOrEqual(toolbar.y);expect(b.bottom).toBeLessThanOrEqual(toolbar.y+toolbar.height);}
 expect(await frame(page)).toBe(original);await page.screenshot({path:`${out}/horizontal-filled-${width}.png`,animations:'disabled'});
 const dock=page.locator('.colour-dock');if(width<768){const b=(await dock.boundingBox())!;await page.mouse.move(b.x+20,b.y+20);await page.mouse.wheel(200,0);await expect.poll(()=>dock.evaluate(e=>e.scrollLeft)).toBeGreaterThan(0);}
 await button(page,'Browse Colours').focus();if(width<768)expect(await dock.evaluate(e=>e.scrollLeft)).toBeGreaterThan(0);
 expect(await button(page,'Close edits').boundingBox()).toEqual(close);
 const browse=(await button(page,'Browse Colours').boundingBox())!;expect(browse.x).toBeGreaterThanOrEqual(toolbar.x);expect(browse.x+browse.width).toBeLessThanOrEqual(close.x);
 await page.screenshot({path:`${out}/horizontal-scrolled-${width}.png`,animations:'disabled'});
 await button(page,'Royalty Blue').click();const painted=await frame(page);expect(painted).not.toBe(original);
 await page.screenshot({path:`${out}/horizontal-painted-${width}.png`,animations:'disabled'});
 await sampleOnClick(page,'.close-edits');await button(page,'Close edits').click();await page.waitForTimeout(430);
 const closing=await page.evaluate(()=>(window as any).__toolbarMotion);expect(closing.at(-1).left-closing[0].left).toBeGreaterThan(50);
 for(const s of closing){expect(Math.abs(s.right-(width-edge))).toBeLessThan(.5);expect(Math.abs(s.centreY-base)).toBeLessThan(.5);}
 await expect(button(page,'Edits')).toBeFocused();expect(await frame(page)).toBe(painted);await page.screenshot({path:`${out}/after-close-${width}.png`,animations:'disabled'});
 await button(page,'Edits').click();await expect(button(page,'Royalty Blue')).toHaveAttribute('aria-pressed','true');expect(await frame(page)).toBe(painted);
 await button(page,'Lighting').click();await expect(page.locator('.edits-toggle')).toHaveAttribute('aria-expanded','false');await page.waitForTimeout(350);
 const orbit=(await page.locator('.lighting-orbit').boundingBox())!;expect(orbit.width).toBe(width<768?270:246);expect(orbit.x).toBe(edge);expect(orbit.x+orbit.width).toBeLessThanOrEqual(width-edge);expect(orbit.y).toBeGreaterThanOrEqual(64);
 await page.screenshot({path:`${out}/position-lighting-${width}.png`,animations:'disabled'});
 await button(page,'Morning').click();await expect(button(page,'Lighting')).toHaveAttribute('aria-expanded','true');await button(page,'Lighting').click();await button(page,'Lighting').click();await expect(button(page,'Morning')).toHaveAttribute('aria-pressed','true');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 fs.writeFileSync(`${out}/motion-${width}.json`,JSON.stringify({viewport:{width,height},baseline:base,opening,closing},null,2));
});
