import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {PNG} from 'pngjs';
import {parseSemanticProject} from '../src/semantic.ts';
import {writeFlowCanvas} from '../src/flow-canvas-export.ts';
import {canvasOpacityCases} from '../tests/fixtures/canvas-opacity.ts';

const project=parseSemanticProject(readFileSync('examples/hello.project.json','utf8'));project.pages=canvasOpacityCases();
const out=resolve('output/canvas-opacity-check');mkdirSync(out,{recursive:true});await writeFlowCanvas(project,out,new Map([['assets/opacity-image.svg',readFileSync('tests/fixtures/canvas-opacity-image.svg')]]));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:1800,height:1100},acceptDownloads:true}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const choose=async(id:string)=>page.locator(`[data-object-id="${id}"]`).click();
const button=(name:string)=>page.getByRole('button',{name,exact:true});
const input=()=>page.getByLabel('不透明度（%）',{exact:true});
const fill=async(value:string)=>{await input().fill(value);await input().press('Enter');};
const alpha=async(id:string)=>page.locator(`[id="${id}"]`).evaluate(el=>getComputedStyle(el).opacity);
const save=async(name:string)=>{const event=page.waitForEvent('download');await button('保存画布').click();await (await event).saveAs(join(out,name));return JSON.parse(readFileSync(join(out,name),'utf8'));};
const pixel=async()=>{const png=PNG.sync.read(await page.locator('#opacity-swatch').screenshot());const i=(13*png.width+13)*4;return [...png.data.subarray(i,i+4)];};
const swatch='opacity-swatch';
try{
 await page.goto(pathToFileURL(join(out,'index.html')).href);await choose(swatch);
 assert.equal(await input().count(),1);assert.equal(await alpha(swatch),'0.8');
 await fill('50');assert.equal(await alpha(swatch),'0.5');
 // Independent literal expected color: red at half opacity over white, allowing byte rounding.
 const rgba=await pixel();assert.equal(rgba[0],255);assert.ok(rgba[1]>=127&&rgba[1]<=128);assert.ok(rgba[2]>=127&&rgba[2]<=128);assert.equal(rgba[3],255);
 await button('撤销').click();assert.equal(await alpha(swatch),'0.8');assert.equal(await button('撤销').isDisabled(),true);
 await button('重做').click();assert.equal(await alpha(swatch),'0.5');
 for(const value of ['-1','101']){await fill(value);await page.getByRole('status').filter({hasText:'Invalid canvas opacity'}).waitFor();assert.equal(await alpha(swatch),'0.5');assert.equal(await input().inputValue(),'50');}
 // A partially entered exponent is badInput, not an intentional empty/reset value.
 await input().fill('');await input().press('e');assert.equal(await input().evaluate(el=>(el as HTMLInputElement).validity.badInput),true);await input().press('Enter');assert.equal(await alpha(swatch),'0.5');
 await input().fill('22');await input().press('Escape');assert.equal(await alpha(swatch),'0.5');
 await button('撤销').click();assert.equal(await alpha(swatch),'0.8');assert.equal(await button('撤销').isDisabled(),true);await button('重做').click();
 // Blur commits the old target once before selecting the next object.
 await input().fill('25');await choose('isolated');assert.equal(await alpha(swatch),'0.25');assert.equal(await alpha('isolated'),'0.75');assert.equal(await input().inputValue(),'');
 await button('撤销').click();assert.equal(await alpha(swatch),'0.5');await button('重做').click();
 await choose(swatch);await fill('0');assert.equal(await alpha(swatch),'0');
 await choose('isolated');await choose(swatch);assert.equal(await input().inputValue(),'0');await fill('100');assert.equal(await alpha(swatch),'1');
 await fill('');assert.equal(await alpha(swatch),'0.8');await fill('33.3');assert.equal(await alpha(swatch),'0.333');
 await input().fill('20');await button('恢复原不透明度').click();assert.equal(await alpha(swatch),'0.8');await button('撤销').click();assert.equal(await alpha(swatch),'0.333');
 for(const id of ['opacity-image','single-select']){await choose(id);await fill('20');assert.equal(await alpha(id),'0.2');await button('恢复原不透明度').click();assert.equal(await alpha(id),'1');}
 assert.equal(await page.locator('#opacity-image img').evaluate(el=>(el as HTMLImageElement).naturalWidth),24);
 // Nested members edit independently; whole groups stay read-only until compositing exists.
 await choose('group');assert.equal(await input().isDisabled(),true);
 await choose('start');await fill('40');assert.equal(await alpha('start'),'0.4');assert.equal(await alpha('process'),'1');
 await choose('group');await button('锁定对象').click();await choose('start');assert.equal(await input().isDisabled(),true);await choose('group');await button('解锁对象').click();
 await choose('table');await fill('50');await choose('cell-0');await fill('25');assert.equal(await alpha('table'),'0.5');assert.equal(await alpha('cell-0'),'0.25');assert.equal(await alpha('cell-1'),'1');
 await button('锁定对象').click();await choose('table');assert.equal(await input().isDisabled(),true);await choose('cell-0');await button('解锁对象').click();
 const pathBefore=await page.locator('#entry-check svg').innerHTML();
 await choose('entry-check');await fill('60');assert.equal(await alpha('entry-check'),'0.6');assert.equal(await page.locator('#entry-check svg').innerHTML(),pathBefore);
 for(const id of ['dynamic-opacity','frame']){await choose(id);assert.equal(await input().isDisabled(),true);}
 await choose(swatch);await button('复制对象').click();const copy=await page.locator('[data-object-id][aria-pressed=true]').getAttribute('data-object-id');assert.ok(copy);assert.equal(await alpha(copy),'0.333');
 await choose(swatch);await fill('80');assert.equal(await alpha(copy),'0.333');await button('删除对象').click();
 const deleted=await save('opacity-deleted.canvas.json');assert.ok(!deleted.opacities.some((r:{id:string})=>r.id===swatch));
 await button('撤销').click();await choose(swatch);await fill('0');await button('锁定对象').click();assert.equal(await input().isDisabled(),true);
 const saved=await save('opacity.canvas.json');assert.equal(saved.schema,'axurecraft-canvas@11');
 assert.deepEqual(saved.opacities,[{id:swatch,opacity:0},{id:'start',opacity:.4},{id:'table',opacity:.5},{id:'cell-0',opacity:.25},{id:'entry-check',opacity:.6}]);
 await page.getByLabel('页面',{exact:true}).selectOption('opacity-second');assert.equal(await alpha(swatch),'0.8');
 await page.getByLabel('页面',{exact:true}).selectOption('opacity');await choose(swatch);assert.equal(await alpha(swatch),'0');assert.equal(await input().isDisabled(),true);
 await page.reload();await page.getByLabel('打开画布',{exact:true}).setInputFiles(join(out,'opacity.canvas.json'));await page.getByRole('status').filter({hasText:'画布已恢复'}).waitFor();
 await choose(swatch);assert.equal(await alpha(swatch),'0');assert.equal(await alpha(copy),'0.333');assert.equal(await alpha('cell-0'),'0.25');assert.equal(await alpha('entry-check'),'0.6');assert.equal(await input().isDisabled(),true);
 assert.deepEqual(await save('opacity-again.canvas.json'),saved);
 writeFileSync(join(out,'invalid.canvas.json'),JSON.stringify({...saved,opacities:[{id:swatch,opacity:.2},{id:'table',opacity:2}]}));
 await page.getByLabel('打开画布',{exact:true}).setInputFiles(join(out,'invalid.canvas.json'));await page.getByRole('status').filter({hasText:'Invalid canvas opacity'}).waitFor();
 assert.equal(await alpha(swatch),'0');assert.deepEqual(await save('opacity-after-error.canvas.json'),saved);
 assert.deepEqual(errors,[]);const report={pixel:rgba,undoRedo:true,invalidAndEscape:true,blurSelection:true,transparentReselection:true,groupAndLockGuards:true,tableAndConnector:true,copyDelete:true,pageSessions:true,saveReload:true,invalidFileAtomic:true,errors};
 writeFileSync(join(out,'validation.json'),JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
