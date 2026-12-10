import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {parseSemanticProject} from '../src/semantic.ts';
import {writeFlowCanvas} from '../src/flow-canvas-export.ts';
import {canvasBatchSizeCases} from '../tests/fixtures/canvas-batch-size.ts';

const project=parseSemanticProject(readFileSync('examples/hello.project.json','utf8'));project.pages=canvasBatchSizeCases();
const out=resolve('output/canvas-batch-size-check');mkdirSync(out,{recursive:true});await writeFlowCanvas(project,out);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:1600,height:1100},acceptDownloads:true}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const choose=async(ids:string[])=>{await page.locator(`[data-object-id="${ids[0]}"]`).click();for(const id of ids.slice(1))await page.locator(`[data-object-id="${id}"]`).click({modifiers:['Shift']});};
const button=(name:string)=>page.getByRole('button',{name,exact:true});
const input=(name:string)=>page.getByLabel(name,{exact:true});
const fill=async(name:string,value:string)=>{await input(name).fill(value);await input(name).press('Enter');};
const dimensions=async(ids:string[])=>Promise.all(ids.map(id=>page.locator(`[id="${id}"]`).evaluate(el=>{const s=getComputedStyle(el);return [s.width,s.height];})));
const save=async(name:string)=>{const event=page.waitForEvent('download');await button('保存画布').click();await (await event).saveAs(join(out,name));return JSON.parse(readFileSync(join(out,name),'utf8'));};
const endpoint=async(expected:[number,number][])=>{
 const surface=(await page.locator('.flow-surface').boundingBox())!;
 const view=await page.locator('.react-flow__viewport').evaluate(n=>{const m=new DOMMatrixReadOnly(getComputedStyle(n).transform);return {x:m.e,y:m.f,zoom:m.a};});
 const ends=await page.locator('#batch-edge svg > path').first().evaluate(p=>{const path=p as SVGPathElement;return [path.getPointAtLength(0),path.getPointAtLength(path.getTotalLength())].map(point=>{const q=point.matrixTransform(path.getScreenCTM()!);return {x:q.x,y:q.y};});});
 expected.forEach(([x,y],i)=>assert.ok(Math.hypot(ends[i].x-surface.x-view.x-x*view.zoom,ends[i].y-surface.y-view.y-y*view.zoom)<.75));
};
const ids=['arrange-0','arrange-1','arrange-2'];
try{
 await page.goto(pathToFileURL(join(out,'index.html')).href);await choose(ids);
 assert.equal(await input('批量宽度').count(),1);assert.equal(await input('批量宽度').isDisabled(),false);
 await fill('批量宽度','0');await page.getByRole('status').filter({hasText:'Invalid selection size'}).waitFor();
 assert.deepEqual(await dimensions(ids),[['40px','30px'],['60px','40px'],['80px','50px']]);assert.equal(await button('撤销').isDisabled(),true);
 await input('批量宽度').fill('99');await input('批量宽度').press('Escape');assert.equal(await button('撤销').isDisabled(),true);
 await fill('批量宽度','120.5');assert.deepEqual(await dimensions(ids),[['120.5px','30px'],['120.5px','40px'],['120.5px','50px']]);
 await button('撤销').click();assert.deepEqual(await dimensions(ids),[['40px','30px'],['60px','40px'],['80px','50px']]);assert.equal(await button('撤销').isDisabled(),true);
 await button('重做').click();await fill('批量高度','75');assert.deepEqual(await dimensions(ids),[['120.5px','75px'],['120.5px','75px'],['120.5px','75px']]);
 await button('撤销').click();assert.deepEqual(await dimensions(ids),[['120.5px','30px'],['120.5px','40px'],['120.5px','50px']]);await button('重做').click();
 // Blur must target the old selection, even when clicking a different object.
 await input('批量宽度').fill('130');await choose(['nested-a']);assert.equal(await input('W').inputValue(),'40');
 assert.deepEqual(await dimensions(ids),[['130px','75px'],['130px','75px'],['130px','75px']]);
 await choose(['batch-group','nested-a','arrange-0']);await fill('批量宽度','400');
 assert.deepEqual(await dimensions(['nested-a','nested-b','arrange-0']),[['80px','30px'],['120px','20px'],['400px','75px']]);
 await endpoint([[600,335],[750,335]]);await button('撤销').click();assert.deepEqual(await dimensions(['nested-a','nested-b','arrange-0']),[['40px','30px'],['60px','20px'],['130px','75px']]);
 await button('重做').click();await fill('批量高度','200');
 assert.deepEqual(await dimensions(['nested-a','nested-b','arrange-0']),[['80px','60px'],['120px','40px'],['400px','200px']]);await endpoint([[600,370],[750,335]]);
 // Disallowed members must disable the entire batch.
 await choose(['arrange-1']);await button('锁定对象').click();await choose(['arrange-0','arrange-1']);assert.equal(await input('批量宽度').isDisabled(),true);
 await choose(['arrange-1']);await button('解锁对象').click();
 await choose(['nested-a']);await button('锁定对象').click();await choose(['batch-group','arrange-0']);assert.equal(await input('批量高度').isDisabled(),true);
 await choose(['nested-a']);await button('解锁对象').click();
 for(const id of ['table','rotated','cell-0']){await choose(['arrange-0',id]);assert.equal(await input('批量宽度').isDisabled(),true);}
 await choose(ids);await button('复制对象').click();const copies=await page.locator('[data-object-id][aria-pressed=true]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-object-id')!));assert.equal(copies.length,3);
 assert.deepEqual(await dimensions(copies),[['400px','200px'],['130px','75px'],['130px','75px']]);
 await fill('批量宽度','150');await button('删除对象').click();assert.equal(await page.locator(`[id="${copies[0]}"]`).count(),0);await button('撤销').click();assert.deepEqual(await dimensions(copies),[['150px','200px'],['150px','75px'],['150px','75px']]);
 const saved=await save('batch.canvas.json');assert.equal(saved.schema,'axurecraft-canvas@10');
 assert.deepEqual(saved.sizes.filter((s:{id:string})=>ids.includes(s.id)),[{id:'arrange-1',width:130,height:75},{id:'arrange-2',width:130,height:75},{id:'arrange-0',width:400,height:200}]);
 // The late failure follows a valid first resize in the same batch and must roll it all back.
 await input('页面').selectOption('batch-legacy');await choose(['arrange-0','entry']);await fill('批量宽度','100');await page.getByRole('status').filter({hasText:'Regenerate'}).waitFor();
 assert.deepEqual(await dimensions(['arrange-0','entry']),[['40px','30px'],['140px','44px']]);assert.equal(await button('撤销').isDisabled(),true);
 await input('页面').selectOption('batch-size');assert.deepEqual(await dimensions(ids),[['400px','200px'],['130px','75px'],['130px','75px']]);
 await page.reload();await input('打开画布').setInputFiles(join(out,'batch.canvas.json'));await page.getByRole('status').filter({hasText:'画布已恢复'}).waitFor();
 assert.deepEqual(await dimensions(ids),[['400px','200px'],['130px','75px'],['130px','75px']]);await endpoint([[600,370],[750,335]]);
 assert.deepEqual(await save('batch-again.canvas.json'),saved);
 assert.deepEqual(errors,[]);const report={uniformDimensions:true,oneStepUndo:true,ancestorDeduplication:true,connectorEndpoints:true,blurSelection:true,lockGuards:true,copyDelete:true,lateFailureAtomic:true,pageSessions:true,saveReload:true,errors};
 writeFileSync(join(out,'validation.json'),JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
