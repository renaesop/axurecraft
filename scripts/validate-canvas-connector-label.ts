import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {parseSemanticProject} from '../src/semantic.ts';
import {writeFlowCanvas} from '../src/flow-canvas-export.ts';
import {canvasConnectorLabelCases} from '../tests/fixtures/canvas-connector-label.ts';

const project=parseSemanticProject(readFileSync('examples/hello.project.json','utf8'));project.pages=canvasConnectorLabelCases();
const out=resolve('output/canvas-connector-label-check');mkdirSync(out,{recursive:true});await writeFlowCanvas(project,out);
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
const x='标签偏移 X',y='标签偏移 Y';
try{
 await page.goto(pathToFileURL(join(out,'index.html')).href);await choose('label-straight');await at('label-straight',220,60);
 const originalPath=await path('label-straight'),text=await page.locator('#label-straight .rp-text').innerHTML();
 await fill(x,'20');await fill(y,'-15');await at('label-straight',240,45);assert.equal(await path('label-straight'),originalPath);assert.equal(await page.locator('#label-straight .rp-text').innerHTML(),text);
 await button('撤销').click();await at('label-straight',240,60);await button('重做').click();await at('label-straight',240,45);
 await input(x).fill('');await input(x).press('Enter');await page.getByRole('status').filter({hasText:'Invalid connector label offset'}).waitFor();await at('label-straight',240,45);
 await input(x).fill('77');await input(x).press('Escape');assert.equal(await input(x).inputValue(),'20');await at('label-straight',240,45);
 await input(x).fill('35');await choose('label-elbow');await at('label-straight',255,45);assert.equal(await input(x).inputValue(),'0');await button('撤销').click();await at('label-straight',240,45);
 const elbow=await path('label-elbow');await fill(x,'-10');await fill(y,'25');await at('label-elbow',210,235);assert.equal(await path('label-elbow'),elbow);
 await choose('label-curve');const curve=await path('label-curve');await fill(x,'12.5');await fill(y,'-7');await at('label-curve',232.5,353);assert.equal(await path('label-curve'),curve);
 await input(x).fill('99');await button('恢复原标签位置').click();await at('label-curve',220,360);await button('撤销').click();await at('label-curve',232.5,353);
 // Move an attached node: route midpoint changes, saved label offset remains.
 await choose('b');await fill('X','400');await at('label-straight',290,45);await at('label-curve',232.5,353);
 assert.equal(await page.locator('#label-straight svg > path').getAttribute('d'),'M 0 0 L 260 0');
 await choose('label-inner');await fill(x,'10');await fill(y,'-5');await at('label-inner',760,115);
 await choose('label-group');await button('锁定对象').click();await choose('label-inner');assert.equal(await input(x).isDisabled(),true);await choose('label-group');await button('解锁对象').click();
 await button('复制对象').click();const copyId=await page.locator('[data-object-id][aria-pressed=true]').getAttribute('data-object-id');assert.ok(copyId);
 const copied=await save('copied.canvas.json'),copy=copied.objects.added.find((a:{widget:{id:string}})=>a.widget.id===copyId).widget;
 const edge=copy.children.find((w:{source:{guid:string}})=>w.source.guid==='label-inner').id,end=copy.children.find((w:{source:{guid:string}})=>w.source.guid==='gb').id;
 await at(edge,780,135);await choose(end);await fill('X','250');await at(edge,805,135);await at('label-inner',760,115);
 await choose('label-inner');await fill(x,'30');await at('label-inner',780,115);await at(edge,805,135);
 await choose('label-group');await button('删除对象').click();const deleted=await save('deleted.canvas.json');assert.ok(!deleted.connectorLabels.some((e:{id:string})=>e.id==='label-inner'));await at(edge,805,135);
 await button('撤销').click();await at('label-inner',780,115);
 for(const id of ['label-legacy','label-empty','label-dynamic']){await choose(id);assert.equal(await input(x).isDisabled(),true);}
 await choose('label-straight');await button('锁定对象').click();assert.equal(await input(x).isDisabled(),true);
 const saved=await save('labels.canvas.json');assert.equal(saved.schema,'axurecraft-canvas@10');
 assert.deepEqual(saved.connectorLabels,[{id:'label-straight',x:20,y:-15},{id:'label-elbow',x:-10,y:25},{id:'label-curve',x:12.5,y:-7},{id:'label-inner',x:30,y:-5},{id:edge,x:10,y:-5}]);
 await input('页面').selectOption('connector-labels-second');await at('label-straight',220,60);await input('页面').selectOption('connector-labels');await at('label-straight',290,45);
 await page.reload();await input('打开画布').setInputFiles(join(out,'labels.canvas.json'));await page.getByRole('status').filter({hasText:'画布已恢复'}).waitFor();
 await choose('label-straight');assert.equal(await input(x).isDisabled(),true);await at('label-straight',290,45);await at('label-elbow',210,235);await at('label-curve',232.5,353);await at(edge,805,135);
 assert.deepEqual(await save('labels-again.canvas.json'),saved);
 writeFileSync(join(out,'invalid.canvas.json'),JSON.stringify({...saved,connectorLabels:[{id:'label-straight',x:100,y:0},{id:'label-legacy',x:2,y:0}]}));
 await input('打开画布').setInputFiles(join(out,'invalid.canvas.json'));await page.getByRole('status').filter({hasText:'Invalid connector label target'}).waitFor();await at('label-straight',290,45);
 assert.deepEqual(await save('labels-after-error.canvas.json'),saved);assert.deepEqual(errors,[]);
 const report={labelPositions:true,pathAndTextPreserved:true,undoRedo:true,cancelInvalidBlur:true,nodeFollow:true,copyReroute:true,deleteReferences:true,readOnlyAndLocks:true,pageSessions:true,saveReload:true,invalidFileAtomic:true,errors};
 writeFileSync(join(out,'validation.json'),JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
