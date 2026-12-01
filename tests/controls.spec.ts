import {test,expect,type Page} from '@playwright/test';
import fs from 'node:fs';
const out='qa/floating-controls';fs.mkdirSync(out,{recursive:true});
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
async function start(p:Page){await p.goto('/visualiser');await expect(button(p,'Export')).toBeEnabled();const g=button(p,'Dismiss wall guide');if(await g.isVisible())await g.click();}
async function frame(p:Page){await p.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));return p.locator('canvas').evaluate((c:HTMLCanvasElement)=>c.toDataURL());}
async function add(p:Page,name:string){await p.getByLabel('Search shades').fill(name);await p.locator('.shade-tile').first().click();}
async function close(p:Page){await button(p,'Close colours').click();}
async function slots(p:Page){return p.evaluate(()=>JSON.parse(localStorage.getItem('nerolac-palette-v1')||'null'));}

test('collect, replace, activate, apply all, persist: palette never paints implicitly',async({page:p})=>{
 await start(p);await button(p,'Edits').click();const baseline=await frame(p);
 await expect(p.locator('.empty-slot')).toHaveCount(6);await expect(button(p,'Apply to all walls')).toBeDisabled();
 await button(p,'Add colour to slot 3').click();await add(p,'Royalty Blue');await close(p);
 expect((await slots(p))[2]).toBe('royalty-blue');expect(await frame(p)).toBe(baseline);await expect(button(p,'Apply to all walls')).toBeDisabled();
 await button(p,'Browse Colours').click();await add(p,'Burnished Green');await close(p);expect((await slots(p))[0]).toBe('burnished-green');expect(await frame(p)).toBe(baseline);
 await button(p,'Royalty Blue').click();const painted=await frame(p);expect(painted).not.toBe(baseline);await expect(p.locator('.current-shade')).toContainText('Royalty Blue');
 await p.getByLabel('Selected wall').selectOption('1');await expect(p.locator('.current-shade')).not.toContainText('Royalty Blue');await button(p,'Apply to all walls').click();await expect(p.locator('.current-shade')).toContainText('Royalty Blue');
 const all=await frame(p);await button(p,'Replace slot 3: Royalty Blue').click();await add(p,'Haystack');await close(p);expect(await frame(p)).toBe(all);await expect(button(p,'Apply to all walls')).toBeDisabled();
 await button(p,'Browse Colours').click();for(const name of ['Crisp','Irish Green','Light Sky','Red Ranch'])await add(p,name);await close(p);expect((await slots(p)).filter(Boolean)).toHaveLength(6);
 await button(p,'Browse Colours').click();await expect(p.getByLabel('Choose slot to replace')).toBeVisible();await p.getByLabel('Search shades').fill('Royalty Blue');await expect(p.locator('.shade-tile')).toBeDisabled();
 await p.getByLabel('Choose slot to replace').selectOption('4');await p.locator('.shade-tile').click();await close(p);expect((await slots(p))[4]).toBe('royalty-blue');expect(await frame(p)).toBe(all);
 await button(p,'Haystack').click();const active=await frame(p);await button(p,'Close edits').click();await button(p,'Edits').click();expect(await frame(p)).toBe(active);await expect(button(p,'Haystack')).toHaveAttribute('aria-pressed','true');await expect(p.getByLabel('Selected wall')).toHaveValue('1');
 const saved=await slots(p);await button(p,'Change Room').click();await p.getByRole('button',{name:/Bedroom with two paintable walls/}).click();expect(await slots(p)).toEqual(saved);
 await p.reload();await expect(button(p,'Export')).toBeEnabled();await expect(p.locator('.edits-toggle')).toHaveAttribute('aria-expanded','false');await button(p,'Edits').click();expect(await slots(p)).toEqual(saved);await expect(p.locator('.empty-slot')).toHaveCount(0);await expect(button(p,'Apply to all walls')).toBeDisabled();
  await p.screenshot({animations:'disabled',path:`${out}/filled-slots.png`});
});

for(const [width,height] of [[1440,900],[1280,720],[390,844],[360,780]])test(`expandable controls, lighting and keyboard ${width}x${height}`,async({page:p})=>{
 await p.setViewportSize({width,height});const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url());});await start(p);const baseline=await frame(p);
 await expect(p.locator('.edits-toggle')).toHaveAttribute('aria-expanded','false');await expect(button(p,'Lighting')).toHaveAttribute('aria-expanded','false');await expect(p.getByLabel('Selected wall')).toBeHidden();
 await p.screenshot({animations:'disabled',path:`${out}/collapsed-${width}.png`});
 await button(p,'Edits').focus();await p.keyboard.press('Enter');await expect(p.locator('.edits-toggle')).toHaveAttribute('aria-expanded','true');await expect(p.locator('.empty-slot')).toHaveCount(6);
 await p.screenshot({animations:'disabled',path:`${out}/edits-empty-${width}.png`});await button(p,'Browse Colours').click();await p.screenshot({animations:'disabled',path:`${out}/browse-${width}.png`});
 const panel=(await p.locator('#palette').boundingBox())!;expect(panel.y).toBeGreaterThanOrEqual(64);expect(panel.x).toBeGreaterThanOrEqual(0);expect(panel.x+panel.width).toBeLessThanOrEqual(width);
 await p.keyboard.press('Escape');await expect(button(p,'Browse Colours')).toBeFocused();await p.keyboard.press('Escape');await expect(p.locator('.edits-toggle')).toBeFocused();await expect(p.locator('.edits-toggle')).toHaveAttribute('aria-expanded','false');expect(await frame(p)).toBe(baseline);
 await p.keyboard.press('Tab');expect(await p.evaluate(()=>!!document.activeElement?.closest('[inert]'))).toBe(false);
 await button(p,'Lighting').click();await expect(button(p,'Lighting')).toHaveAttribute('aria-expanded','true');await p.waitForTimeout(350);
 const centre=(await button(p,'Lighting').boundingBox())!;const rects=[];
 for(const name of ['Morning','Afternoon','Evening','Night']){const b=(await button(p,name).boundingBox())!;rects.push(b);expect(b.x).toBeGreaterThanOrEqual(0);expect(b.x+b.width).toBeLessThanOrEqual(width);expect(b.y).toBeGreaterThan(64);expect(b.y+b.height).toBeLessThan(height);}
 expect(rects[0].y).toBeLessThan(centre.y);expect(rects[1].x).toBeGreaterThan(centre.x);expect(rects[2].y).toBeGreaterThan(centre.y);expect(rects[3].x).toBeLessThan(centre.x);
 const edits=(await button(p,'Edits').boundingBox())!;for(const a of [...rects,centre])for(const b of [...rects,centre,edits]){if(a===b)continue;expect(Math.min(a.x+a.width,b.x+b.width)>Math.max(a.x,b.x)&&Math.min(a.y+a.height,b.y+b.height)>Math.max(a.y,b.y)).toBe(false);}
 expect(await frame(p)).toBe(baseline);const frames=new Set<string>();for(const name of ['Morning','Evening','Night','Afternoon']){await button(p,name).click();await expect(button(p,name)).toHaveAttribute('aria-pressed','true');await expect(button(p,'Lighting')).toHaveAttribute('aria-expanded','true');frames.add(await frame(p));}expect(frames.size).toBe(4);expect(await frame(p)).toBe(baseline);
 await p.screenshot({animations:'disabled',path:`${out}/lighting-${width}.png`});await button(p,'Lighting').click();await button(p,'Lighting').click();await expect(button(p,'Afternoon')).toHaveAttribute('aria-pressed','true');await p.keyboard.press('Escape');await expect(button(p,'Lighting')).toBeFocused();expect(await frame(p)).toBe(baseline);
 await button(p,'Edits').click();await button(p,'Lighting').click();await expect(p.locator('.edits-toggle')).toHaveAttribute('aria-expanded','false');await button(p,'Edits').click();await expect(button(p,'Lighting')).toHaveAttribute('aria-expanded','false');
 expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
 await button(p,'Add colour to slot 1').click();await add(p,'Royalty Blue');
 await p.screenshot({animations:'disabled',path:`${out}/browse-collected-${width}.png`});
 const collectedPanel=(await p.locator('#palette').boundingBox())!,finePrint=(await p.locator('#palette .fine-print').boundingBox())!;
 expect(finePrint.y+finePrint.height).toBeLessThanOrEqual(collectedPanel.y+collectedPanel.height);
 for(const name of ['Crisp','Haystack','Burnished Green','Irish Green','Light Sky'])await add(p,name);
 await expect(p.getByLabel('Choose slot to replace')).toBeVisible();
 await p.locator('#palette .fine-print').scrollIntoViewIfNeeded();
 await p.screenshot({animations:'disabled',path:`${out}/browse-full-${width}.png`});
 const fullPanel=(await p.locator('#palette').boundingBox())!,fullNote=(await p.locator('#palette .fine-print').boundingBox())!;
 expect(fullNote.y+fullNote.height).toBeLessThanOrEqual(fullPanel.y+fullPanel.height);
 await close(p);expect(await frame(p)).toBe(baseline);await p.screenshot({animations:'disabled',path:`${out}/edits-filled-${width}.png`});
 const circles=await p.locator('.colour-slot>button>span').evaluateAll(elements=>elements.map(e=>e.getBoundingClientRect().y));expect(Math.max(...circles)-Math.min(...circles)).toBeLessThanOrEqual(1);
 await p.emulateMedia({reducedMotion:'reduce'});await expect(p.locator('.editing-options')).toHaveCSS('transition-duration','0s');await expect(p.locator('.lighting-orbit')).toHaveCSS('transition-duration','0s');
});

test('malformed and unknown stored shade IDs are safely discarded',async({page:p})=>{
 for(const value of ['not json','{}','["unknown",null,"royalty-blue",42,"__proto__"]']){
  await p.addInitScript(v=>localStorage.setItem('nerolac-palette-v1',v),value);await start(p);await button(p,'Edits').click();await expect(p.locator('.colour-slot')).toHaveCount(6);await expect(p.locator('.empty-slot')).toHaveCount(value.startsWith('[')?5:6);
 }
});
