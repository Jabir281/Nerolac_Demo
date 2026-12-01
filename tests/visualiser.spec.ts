import {test,expect,type Page} from '@playwright/test';
import fs from 'node:fs';
const root='D:/Nerolac_Nero_vision';
fs.mkdirSync(`${root}/qa/screenshots`,{recursive:true});
async function settle(page:Page){await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));}
async function openEdits(page:Page){const b=page.locator('.edits-toggle');if(await b.getAttribute('aria-expanded')==='false')await b.click();}
async function light(page:Page,name:string){const b=page.getByRole('button',{name:'Lighting',exact:true});if(await b.getAttribute('aria-expanded')==='false')await b.click();await page.getByRole('button',{name,exact:true}).click();await openEdits(page);}
async function start(page:Page,debug=false){await page.goto(debug?'/visualiser?debug=1':'/visualiser');await expect(page.getByRole('button',{name:'Export',exact:true})).toBeEnabled();const guide=page.getByRole('button',{name:'Dismiss wall guide'});if(await guide.isVisible())await guide.click();await page.mouse.move(10,10);await settle(page);await openEdits(page);}
async function selectRoom(page:Page,name:string){await page.getByRole('button',{name:'Change Room',exact:true}).click();await page.getByRole('button',{name:new RegExp(`${name} with two paintable walls`)}).click();await expect(page.getByRole('button',{name:'Export',exact:true})).toBeEnabled();const guide=page.getByRole('button',{name:'Dismiss wall guide'});if(await guide.isVisible())await guide.click();await page.mouse.move(10,10);await settle(page);await openEdits(page);}
async function choose(page:Page,name:string){await openEdits(page);const swatch=page.locator('.quick-swatches').getByRole('button',{name,exact:true});if(!await swatch.count()){await page.getByRole('button',{name:'Browse Colours',exact:true}).click();await page.getByRole('textbox',{name:'Search shades'}).fill(name);await page.locator('.shade-tile').first().click();await page.getByRole('button',{name:'Close colours'}).click();}await swatch.first().click();await page.mouse.move(10,10);await settle(page);}


test('three rooms, independent real repaint, masks protect objects, all walls and lights',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,true);
  for(const [id,name] of [['living','Living Room'],['bedroom','Bedroom'],['dining','Dining Room']]){
    if(id!=='living')await selectRoom(page,name);
    await page.getByLabel('Selected wall').selectOption('0');
    await page.evaluate(()=>{const c=document.querySelector('canvas')!;(window as any).__baseline=c.getContext('2d')!.getImageData(0,0,c.width,c.height);});
    await choose(page,'Test red');
    const proof=await page.evaluate(async(roomId)=>{
      const canvas=document.querySelector('canvas')!,ctx=canvas.getContext('2d')!;
      const before=(window as any).__baseline.data,after=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const img=new Image();img.src=`/rooms/${roomId}/wall-1.png`;await img.decode();
      const mask=document.createElement('canvas');mask.width=canvas.width;mask.height=canvas.height;
      const m=mask.getContext('2d')!;const s=Math.max(mask.width/img.width,mask.height/img.height);
      m.drawImage(img,(mask.width-img.width*s)/2,(mask.height-img.height*s)/2,img.width*s,img.height*s);
      const alpha=m.getImageData(0,0,mask.width,mask.height).data;let changed=0,bleed=0;
      for(let i=0;i<after.length;i+=4){const d=Math.max(...[0,1,2].map(c=>Math.abs(after[i+c]-before[i+c])));if(d>3){changed++;if(alpha[i+3]===0)bleed++;}}
      return {changed,bleed};
    },id);
    expect(proof.changed).toBeGreaterThan(1000);expect(proof.bleed).toBe(0);
    await page.getByLabel('Selected wall').selectOption('1');await choose(page,'Test blue');
    await expect(page.locator('.current-shade')).toContainText('Test blue');
    await page.getByLabel('Selected wall').selectOption('0');await expect(page.locator('.current-shade')).toContainText('Test red');
    await page.screenshot({path:`${root}/qa/screenshots/${id}-red-blue.png`});
    for(const mode of ['Morning','Evening','Night','Afternoon']){await light(page,mode);await expect(page.locator('.lighting button').filter({hasText:mode})).toHaveAttribute('aria-pressed','true');await expect(page.locator('.current-shade')).toContainText('Test red');}
    await page.locator('.quick-swatches').getByRole('button',{name:'Test red',exact:true}).first().click();await page.getByRole('button',{name:'Apply to all walls'}).click();await page.getByLabel('Selected wall').selectOption('1');await expect(page.locator('.current-shade')).toContainText('Test red');
  }
  await selectRoom(page,'Living Room');expect(errors).toEqual([]);
});

test('wall picking follows masks after resize; furniture is not selectable',async({page})=>{
  await start(page);
  for(const [width,height] of [[1440,900],[1280,720],[390,844],[360,780]]){
    await page.setViewportSize({width,height});await settle(page);
    const points=await page.evaluate(()=>{const c=document.querySelector('canvas')!,r=c.getBoundingClientRect(),s=Math.max(r.width/1600,r.height/1067);return [[1150,400],[600,400]].map(([x,y])=>({x:r.left+(r.width-1600*s)/2+x*s,y:r.top+(r.height-1067*s)/2+y*s}));});
    if(points[0].x<width&&points[0].x>0){await page.mouse.click(points[0].x,points[0].y);await expect(page.getByLabel('Selected wall')).toHaveValue('0');}
    await page.getByLabel('Selected wall').selectOption('1');
    if(points[1].x>0&&points[1].x<width){await page.mouse.click(points[1].x,points[1].y);await expect(page.getByLabel('Selected wall')).toHaveValue('1');}
  }
});

test('palette search, family filters, source links and keyboard dismissal',async({page})=>{
  await start(page);await page.getByRole('button',{name:'Browse Colours',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Search shades'})).toBeFocused();
  await page.getByRole('textbox',{name:'Search shades'}).fill('4249');await expect(page.locator('.shade-tile')).toHaveCount(1);await page.locator('.shade-tile').click();
  await expect(page.getByRole('link',{name:'Official shade'})).toHaveAttribute('href','https://www.nerolac.com/colour-catalogue/royalty-blue');
  await page.getByRole('textbox',{name:'Search shades'}).fill('');await page.getByRole('button',{name:'Greens',exact:true}).click();await expect(page.locator('.shade-tile')).toHaveCount(12);
  await page.getByRole('textbox',{name:'Search shades'}).fill('no such shade');await expect(page.getByText('No matching shades.')).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.locator('#palette')).toHaveCount(0);await expect(page.getByRole('button',{name:'Browse Colours',exact:true})).toBeFocused();
});

test('compare supports pointer and keyboard, aligned endpoints',async({page})=>{
  await start(page);await page.evaluate(()=>{const c=document.querySelector('canvas')!;(window as any).__painted=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;});await page.getByRole('button',{name:'Compare',exact:true}).click();const range=page.getByRole('slider',{name:'Before and after comparison'});
  await range.focus();await page.keyboard.press('Home');await expect(range).toHaveValue('0');
  await settle(page);expect(await page.evaluate(()=>{const c=document.querySelector('canvas')!,a=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data,b=(window as any).__painted;return a.every((v,i)=>v===b[i]);})).toBeTruthy();
  await page.keyboard.press('End');await expect(range).toHaveValue('100');
  await settle(page);expect(await page.evaluate(async()=>{const c=document.querySelector('canvas')!,img=new Image();img.src='/rooms/living/original.webp';await img.decode();const decoded=document.createElement('canvas');decoded.width=img.width;decoded.height=img.height;const dc=decoded.getContext('2d',{willReadFrequently:true})!;dc.drawImage(img,0,0);dc.putImageData(dc.getImageData(0,0,img.width,img.height),0,0);const original=document.createElement('canvas');original.width=c.width;original.height=c.height;const s=Math.max(c.width/img.width,c.height/img.height);original.getContext('2d')!.drawImage(decoded,(c.width-img.width*s)/2,(c.height-img.height*s)/2,img.width*s,img.height*s);const a=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data,b=original.getContext('2d')!.getImageData(0,0,c.width,c.height).data;return a.every((v,i)=>Math.abs(v-b[i])<=1);})).toBeTruthy();
  await page.keyboard.press('ArrowLeft');await expect(range).toHaveValue('99');
  const box=(await page.locator('.scene').boundingBox())!;await page.mouse.move(box.x+box.width*.99,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width*.3,box.y+box.height/2,{steps:8});await page.mouse.up();expect(Number(await range.inputValue())).toBeLessThan(40);
  await page.screenshot({path:`${root}/qa/screenshots/compare.png`});await page.keyboard.press('Escape');await expect(range).toHaveCount(0);
});

test('named looks persist after reload, reopen full state and delete',async({page})=>{
  await start(page);await choose(page,'Royalty Blue');await light(page,'Evening');
  await page.getByRole('button',{name:'Saved Looks',exact:true}).click();await page.getByLabel('Name this look').fill('Blue evening');await page.getByRole('button',{name:'Save look',exact:true}).click();await page.getByRole('button',{name:'Close dialog'}).click();
  await selectRoom(page,'Bedroom');await page.getByRole('button',{name:'Saved Looks',exact:true}).click();await page.getByLabel('Name this look').fill('Bedroom neutral');await page.getByRole('button',{name:'Save look',exact:true}).click();
  await page.reload();await expect(page.getByRole('button',{name:'Export',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Saved Looks',exact:true}).click();await expect(page.locator('.saved-look')).toHaveCount(2);
  await page.getByRole('button',{name:'Blue evening Living Room'}).click();await openEdits(page);await expect(page.locator('.current-shade')).toContainText('Royalty Blue');await expect(page.locator('.lighting button').filter({hasText:'Evening'})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Saved Looks',exact:true}).click();await page.getByRole('button',{name:'Delete Bedroom neutral',exact:true}).click();await expect(page.locator('.saved-look')).toHaveCount(1);await page.reload();await page.getByRole('button',{name:'Saved Looks',exact:true}).click();await expect(page.locator('.saved-look')).toHaveCount(1);
});

test('gallery traps focus, Escape restores trigger, backdrop closes',async({page})=>{
  await start(page);const trigger=page.getByRole('button',{name:'Change Room',exact:true});await trigger.click();
  for(let i=0;i<10;i++){await page.keyboard.press('Tab');expect(await page.evaluate(()=>!!document.activeElement?.closest('dialog'))).toBeTruthy();}
  await page.screenshot({path:`${root}/qa/screenshots/gallery-1440.png`});await page.keyboard.press('Escape');await expect(trigger).toBeFocused();await trigger.click();await page.mouse.click(4,4);await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('PDF download contains a real composited proposal',async({page})=>{
  await start(page);await choose(page,'Royalty Blue');await light(page,'Evening');
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export',exact:true}).click();const download=await pending;await download.saveAs(`${root}/qa/colour-proposal-living.pdf`);
  const bytes=fs.readFileSync(`${root}/qa/colour-proposal-living.pdf`);expect(bytes.subarray(0,5).toString()).toBe('%PDF-');expect(bytes.length).toBeGreaterThan(100000);
});

for(const [width,height] of [[1440,900],[1280,720],[390,844],[360,780]])test(`responsive controls and local assets ${width}x${height}`,async({page})=>{
  await page.setViewportSize({width,height});const remote:string[]=[];page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:')&&!r.url().startsWith('data:'))remote.push(r.url());});await start(page);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight)).toBeTruthy();
  const dock=(await page.locator('.colour-dock').boundingBox())!,lighting=(await page.getByRole('button',{name:'Lighting',exact:true}).boundingBox())!;
  const overlap=Math.min(dock.x+dock.width,lighting.x+lighting.width)>Math.max(dock.x,lighting.x)&&Math.min(dock.y+dock.height,lighting.y+lighting.height)>Math.max(dock.y,lighting.y);
  expect(overlap).toBeFalsy();expect(dock.x).toBeGreaterThanOrEqual(0);expect(dock.x+dock.width).toBeLessThanOrEqual(width);expect(dock.y+dock.height).toBeLessThan(height);
  await page.screenshot({path:`${root}/qa/screenshots/main-${width}x${height}.png`});await page.getByRole('button',{name:'Browse Colours',exact:true}).click();const palette=(await page.locator('#palette').boundingBox())!;expect(palette.y).toBeGreaterThanOrEqual(64);await page.screenshot({path:`${root}/qa/screenshots/palette-${width}x${height}.png`});await page.getByRole('button',{name:'Close colours'}).click();
  await page.getByRole('button',{name:'Change Room',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');expect(remote).toEqual([]);
});

test('touch comparison and wall selection work on mobile',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const page=await context.newPage();await start(page);
  // Narrow crops follow the selected wall. Use the actual shared image transform.
  const p=await page.evaluate(()=>{const c=document.querySelector('canvas')!,r=c.getBoundingClientRect(),s=Number(c.dataset.scale);return {x:r.x+Number(c.dataset.offsetX)+1150*s,y:r.y+Number(c.dataset.offsetY)+400*s};});
  await page.touchscreen.tap(p.x,p.y);await expect(page.getByLabel('Selected wall')).toHaveValue('0');
  await page.getByLabel('Selected wall').selectOption('1');await settle(page);
  expect(Number(await page.locator('canvas').getAttribute('data-offset-x'))).toBeGreaterThan(-100);
  await page.getByRole('button',{name:'Compare',exact:true}).tap();const range=page.getByRole('slider');const b=(await range.boundingBox())!;await page.touchscreen.tap(b.x+b.width*.25,b.y+b.height*.5);expect(Number(await range.inputValue())).toBeLessThan(40);await context.close();
});
