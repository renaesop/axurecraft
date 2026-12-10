import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {parseSemanticProject} from '../src/semantic.ts';
import {writeFlowCanvas} from '../src/flow-canvas-export.ts';
import {canvasFreeEndCases} from '../tests/fixtures/canvas-free-end.ts';

const project=parseSemanticProject(readFileSync('examples/hello.project.json','utf8'));project.pages=canvasFreeEndCases();
const out=resolve('output/canvas-free-end-check');mkdirSync(out,{recursive:true});await writeFlowCanvas(project,out);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:1800,height:1100},acceptDownloads:true}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const choose=async(id:string)=>page.locator(`[data-object-id="${id}"]`).click();
const button=(name:string)=>page.getByRole('button',{name,exact:true});
const input=(name:string)=>page.getByLabel(name,{exact:true});
const fill=async(name:string,value:string)=>{await input(name).fill(value);await input(name).press('Enter');};
const save=async(name:string)=>{const event=page.waitForEvent('download');await button('保存画布').click();await (await event).saveAs(join(out,name));return JSON.parse(readFileSync(join(out,name),'utf8'));};
const at=async(id:string,x:number,y:number)=>{
 const surface=(await page.locator('.flow-surface').boundingBox())!;
 const view=await page.locator('.react-flow__viewport').evaluate(n=>{const m=new DOMMatrixReadOnly(getComputedStyle(n).transform);return {x:m.e,y:m.f,zoom:m.a};});
 const box=(await page.locator(`[id="${id}"] .rp-text`).boundingBox())!;
 assert.ok(Math.hypot(box.x+box.width/2-surface.x-view.x-x*view.zoom,box.y+box.height/2-surface.y-view.y-y*view.zoom)<.75,`${id} label must be at ${x},${y}`);
};
const path=(id:string)=>page.locator(`[id="${id}"] svg`).innerHTML();
// Measure actual SVG path endpoints in screen coordinates, including canvas pan/zoom.
const ends=async(id:string,start:[number,number],end:[number,number])=>{
 const surface=(await page.locator('.flow-surface').boundingBox())!;
 const view=await page.locator('.react-flow__viewport').evaluate(n=>{const m=new DOMMatrixReadOnly(getComputedStyle(n).transform);return {x:m.e,y:m.f,zoom:m.a};});
 const actual=await page.locator(`[id="${id}"] svg > path`).evaluate((node)=>{const p=node as SVGPathElement,m=p.getScreenCTM()!;return [p.getPointAtLength(0),p.getPointAtLength(p.getTotalLength())].map(v=>{const q=new DOMPoint(v.x,v.y).matrixTransform(m);return [q.x,q.y];});});
 for(const [i,expected] of [start,end].entries())assert.ok(Math.hypot(actual[i][0]-surface.x-view.x-expected[0]*view.zoom,actual[i][1]-surface.y-view.y-expected[1]*view.zoom)<.75,`${id} endpoint ${i} expected ${expected}, got ${actual[i]}`);
};
try{
 await page.goto(pathToFileURL(join(out,'index.html')).href);await choose('label-straight');
 assert.equal(await input('终点 X').count(),1,'free endpoint coordinates must be editable');assert.equal(await input('起点 X').isDisabled(),true);
 await ends('label-straight',[140,60],[300,60]);
 await fill('终点 X','400');await fill('终点 Y','-20');await ends('label-straight',[140,60],[400,-20]);await at('label-straight',270,20);
 assert.equal(await page.locator('#label-straight svg > path').getAttribute('d'),'M 0 80 L 260 0');
 await button('撤销').click();await ends('label-straight',[140,60],[400,60]);await button('重做').click();await ends('label-straight',[140,60],[400,-20]);
 await input('终点 X').fill('');await input('终点 X').press('Enter');await page.getByRole('status').filter({hasText:'Invalid free endpoint coordinates'}).waitFor();await ends('label-straight',[140,60],[400,-20]);
 await input('终点 X').fill('77');await input('终点 X').press('Escape');assert.equal(await input('终点 X').inputValue(),'400');
 await input('终点 X').fill('420');await choose('label-elbow');await ends('label-straight',[140,60],[420,-20]);await button('撤销').click();await ends('label-straight',[140,60],[400,-20]);
 await fill('终点 X','400');await fill('终点 Y','300');await ends('label-elbow',[140,160],[400,300]);assert.equal(await page.locator('#label-elbow svg > path').getAttribute('d'),'M 0 0 L 80 0 L 80 140 L 260 140');
 await choose('label-curve');await fill('起点 X','120');await fill('终点 X','340');await fill('终点 Y','380');await ends('label-curve',[120,360],[340,380]);
 await input('起点 X').fill('99');await button('恢复原起点').click();await ends('label-curve',[140,360],[340,380]);await button('撤销').click();await ends('label-curve',[120,360],[340,380]);
 await choose('a');await fill('X','90');await ends('label-straight',[190,60],[400,-20]);
 await choose('label-inner');await fill('终点 X','250');await fill('终点 Y','30');await ends('label-inner',[700,120],[850,130]);
 await choose('label-group');await fill('W','600');await fill('H','200');await ends('label-inner',[800,140],[1100,160]);
 await choose('label-inner');await fill('终点 X','550');await ends('label-inner',[800,140],[1150,160]);
 await choose('label-group');await button('锁定对象').click();await choose('label-inner');assert.equal(await input('终点 X').isDisabled(),true);await choose('label-group');await button('解锁对象').click();
 await button('复制对象').click();const copyId=await page.locator('[data-object-id][aria-pressed=true]').getAttribute('data-object-id');assert.ok(copyId);
 const copied=await save('copied.canvas.json'),copy=copied.objects.added.find((a:{widget:{id:string}})=>a.widget.id===copyId).widget;
 const edge=copy.children.find((w:{source:{guid:string}})=>w.source.guid==='label-inner').id,node=copy.children.find((w:{source:{guid:string}})=>w.source.guid==='ga').id;
 await ends(edge,[820,160],[1170,180]);await choose(node);await fill('X','50');await ends(edge,[870,160],[1170,180]);
 await choose('label-group');await button('删除对象').click();const deleted=await save('deleted.canvas.json');assert.ok(!deleted.freeEnds.some((e:{id:string})=>e.id==='label-inner'));await ends(edge,[870,160],[1170,180]);await button('撤销').click();await ends('label-inner',[800,140],[1150,160]);
 for(const id of ['label-legacy','label-dynamic']){await choose(id);assert.equal(await input('终点 X').isDisabled(),true);}
 await choose('label-straight');await button('锁定对象').click();assert.equal(await input('终点 X').isDisabled(),true);
 const saved=await save('free-ends.canvas.json');assert.equal(saved.schema,'axurecraft-canvas@11');
 assert.deepEqual(saved.freeEnds,[{id:'label-straight',end:{x:400,y:-20}},{id:'label-elbow',end:{x:400,y:300}},{id:'label-curve',start:{x:120,y:360},end:{x:340,y:380}},{id:'label-inner',end:{x:275,y:30}}]);
 await input('页面').selectOption('connector-labels-second');await ends('label-straight',[140,60],[300,60]);await input('页面').selectOption('connector-labels');await ends('label-straight',[190,60],[400,-20]);
 await page.reload();await input('打开画布').setInputFiles(join(out,'free-ends.canvas.json'));await page.getByRole('status').filter({hasText:'画布已恢复'}).waitFor();
 await choose('label-straight');assert.equal(await input('终点 X').isDisabled(),true);await ends('label-straight',[190,60],[400,-20]);await ends('label-elbow',[140,160],[400,300]);await ends('label-curve',[120,360],[340,380]);await ends(edge,[870,160],[1170,180]);
 assert.deepEqual(await save('again.canvas.json'),saved);
 writeFileSync(join(out,'invalid.canvas.json'),JSON.stringify({...saved,freeEnds:[{id:'label-straight',end:{x:100,y:0}},{id:'label-straight',start:{x:2,y:0}}]}));
 await input('打开画布').setInputFiles(join(out,'invalid.canvas.json'));await page.getByRole('status').filter({hasText:'Invalid free endpoint record'}).waitFor();await ends('label-straight',[190,60],[400,-20]);assert.deepEqual(await save('after-error.canvas.json'),saved);assert.deepEqual(errors,[]);
 const report={svgEndpoints:true,attachedPortPreserved:true,curveAndBends:true,undoRedo:true,invalidEscapeBlur:true,groupResize:true,copyAndDeletion:true,readOnlyAndLocks:true,pageSessions:true,saveReload:true,invalidFileAtomic:true,errors};writeFileSync(join(out,'validation.json'),JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
