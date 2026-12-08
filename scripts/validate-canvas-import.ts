import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {parseSemanticProject} from '../src/semantic.ts';
import {writeFlowCanvas} from '../src/flow-canvas-export.ts';
import {canvasImportPages,canvasImportDocument} from '../tests/fixtures/canvas-import.ts';

const project=parseSemanticProject(readFileSync('examples/hello.project.json','utf8'));
project.pages=canvasImportPages();const out=resolve('output/canvas-import-check');mkdirSync(out,{recursive:true});
await writeFlowCanvas(project,out);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:1400,height:900},acceptDownloads:true});
const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
await page.addInitScript(`
 // Plain JavaScript keeps the test hook independent of transpiler-generated helpers.
 const reads=new Map(),patched=new WeakSet();
 window.__canvasReads=reads;
 const schedule=window.setTimeout.bind(window);window.__canvasReadTimeouts=[];
 window.setTimeout=(callback,delay,...args)=>{
  if(delay===30000)window.__canvasReadTimeouts.push(()=>callback(...args));
  return schedule(callback,delay,...args);
 };
 const delay=event=>{
  const input=event.target;if(!(input instanceof HTMLInputElement)||input.type!=='file')return;
  const file=input.files?.[0];if(!file?.name.startsWith('delayed-')||patched.has(file))return;patched.add(file);
  const original=file.text.bind(file);
  Object.defineProperty(file,'text',{value:()=>{
   const contents=original();
   return new Promise((resolve,reject)=>reads.set(file.name,{release:async()=>resolve(await contents),reject:()=>reject(new Error('Read failed'))}));
  }});
 };
 document.addEventListener('input',delay,true);document.addEventListener('change',delay,true);
`);
const select=()=>page.locator('[data-object-id="note"]').click();
const x=()=>page.getByLabel('X',{exact:true});
const button=(name:string)=>page.getByRole('button',{name,exact:true});
const status=()=>page.getByRole('status');
const saved=()=>page.getByLabel('保存状态',{exact:true});
const setX=async(value:number)=>{await x().fill(String(value));await x().press('Enter');};
const open=async(name:string,value:number)=>{
 await page.getByLabel('打开画布',{exact:true}).setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(canvasImportDocument(project.pages[0],project.sourceSha256,value))});
 await page.waitForFunction(name=>(window as any).__canvasReads.has(name),name);
};
const frame=()=>page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const release=async(name:string)=>{
 await page.evaluate(async name=>{await (window as any).__canvasReads.get(name).release();},name);
 await frame();
};
const reject=async(name:string)=>{await page.evaluate(name=>(window as any).__canvasReads.get(name).reject(),name);await frame();};
const fresh=async()=>{await page.reload();await select();};
const quick=async(text:string)=>{await page.getByLabel('打开画布',{exact:true}).setInputFiles({name:'quick.json',mimeType:'application/json',buffer:Buffer.from(text)});};
try{
 await page.goto(pathToFileURL(join(out,'index.html')).href);await select();
 await setX(140);await open('delayed-edit.json',700);await setX(180);await release('delayed-edit.json');
 assert.equal(await x().inputValue(),'180','a late file read must not overwrite newer edits');
 assert.equal(await saved().textContent(),'未保存修改');
 await button('撤销').click();assert.equal(await x().inputValue(),'140');
 await button('重做').click();assert.equal(await x().inputValue(),'180');
 // A fresh import is one undo step and establishes the saved checkpoint.
 await quick(canvasImportDocument(project.pages[0],project.sourceSha256,700));await status().filter({hasText:'画布已恢复'}).waitFor();
 assert.equal(await x().inputValue(),'700');assert.equal(await saved().textContent(),'无未保存修改');
 await button('撤销').click();assert.equal(await x().inputValue(),'180');assert.equal(await saved().textContent(),'未保存修改');
 await button('重做').click();assert.equal(await x().inputValue(),'700');assert.equal(await saved().textContent(),'无未保存修改');

 await fresh();await open('delayed-draft.json',700);await x().fill('175');await release('delayed-draft.json');
 assert.equal(await x().inputValue(),'175','an uncommitted inspector draft must survive a late read');
 await x().press('Enter');assert.equal(await saved().textContent(),'未保存修改');
 await button('撤销').click();assert.equal(await x().inputValue(),'100');
 await open('delayed-drag.json',700);
 const node=await page.locator('.react-flow__node[data-id="note"]').boundingBox();assert.ok(node);
 await page.mouse.move(node.x+30,node.y+30);await page.mouse.down();await page.mouse.move(node.x+55,node.y+30,{steps:3});
 await release('delayed-drag.json');await page.mouse.up();
 assert.equal(await x().inputValue(),'125','a pending read must not reset an ongoing drag');
 await button('撤销').click();assert.equal(await x().inputValue(),'100');

 await fresh();await open('delayed-first.json',700);await open('delayed-second.json',800);
 await release('delayed-second.json');assert.equal(await x().inputValue(),'800');
 await release('delayed-first.json');assert.equal(await x().inputValue(),'800');
 assert.equal(await status().textContent(),'画布已恢复');assert.equal(await saved().textContent(),'无未保存修改');
 await button('撤销').click();assert.equal(await x().inputValue(),'100','superseded reads must not enter undo history');

 await fresh();await open('delayed-old-error.json',700);await open('delayed-current.json',800);
 await reject('delayed-old-error.json');assert.equal(await status().textContent(),'正在读取画布…');assert.equal(await button('取消打开').isDisabled(),false);
 await release('delayed-current.json');assert.equal(await x().inputValue(),'800');

 await fresh();await setX(140);await open('delayed-cancel.json',700);await button('取消打开').click();
 const cancelled=await status().textContent();assert.equal(cancelled,'已取消打开画布');
 await release('delayed-cancel.json');assert.equal(await status().textContent(),cancelled);assert.equal(await x().inputValue(),'140');
 assert.equal(await button('取消打开').isDisabled(),true);
 await open('delayed-undo.json',700);await button('撤销').click();await release('delayed-undo.json');
 assert.equal(await x().inputValue(),'100');assert.equal(await saved().textContent(),'无未保存修改');
 await open('delayed-redo.json',700);await page.locator('.flow-editor').press('Control+Shift+z');await release('delayed-redo.json');
 assert.equal(await x().inputValue(),'140');assert.equal(await saved().textContent(),'未保存修改');
 await open('delayed-reset.json',700);await button('恢复原布局').click();await release('delayed-reset.json');assert.equal(await x().inputValue(),'100');

 await fresh();await setX(160);await open('delayed-save.json',700);
 const download=page.waitForEvent('download');await button('保存画布').click();await (await download).saveAs(join(out,'checkpoint.canvas.json'));
 assert.deepEqual(JSON.parse(readFileSync(join(out,'checkpoint.canvas.json'),'utf8')).moves,[{id:'note',x:160,y:60}]);
 await release('delayed-save.json');assert.equal(await x().inputValue(),'160');assert.equal(await saved().textContent(),'无未保存修改');
 assert.equal(await status().textContent(),'画布下载已发起');
 await button('撤销').click();assert.equal(await x().inputValue(),'100');assert.equal(await saved().textContent(),'未保存修改');
 await button('重做').click();assert.equal(await x().inputValue(),'160');assert.equal(await saved().textContent(),'无未保存修改');

 await fresh();await setX(140);await open('delayed-page.json',700);
 await page.getByLabel('页面',{exact:true}).selectOption('import-b');await select();await setX(260);
 await release('delayed-page.json');assert.equal(await x().inputValue(),'260');
 await page.getByLabel('页面',{exact:true}).selectOption('import-a');await select();assert.equal(await x().inputValue(),'140');
 await button('撤销').click();assert.equal(await x().inputValue(),'100');
 await page.getByLabel('页面',{exact:true}).selectOption('import-b');await select();assert.equal(await x().inputValue(),'260');

 await fresh();await setX(150);await open('delayed-failure.json',700);await reject('delayed-failure.json');
 await status().filter({hasText:'Read failed'}).waitFor();assert.equal(await x().inputValue(),'150');assert.equal(await saved().textContent(),'未保存修改');
 assert.equal(await button('取消打开').isDisabled(),true);
 await quick('{invalid json');await status().filter({hasText:'SyntaxError'}).waitFor();assert.equal(await x().inputValue(),'150');
 await quick(canvasImportDocument(project.pages[0],'different-source',700));await status().filter({hasText:'baseline conflict'}).waitFor();
 assert.equal(await x().inputValue(),'150');
 await open('delayed-timeout.json',700);
 await page.evaluate(()=>(window as any).__canvasReadTimeouts.at(-1)());
 await status().filter({hasText:'读取画布超时'}).waitFor();assert.equal(await button('取消打开').isDisabled(),true);
 await release('delayed-timeout.json');assert.equal(await x().inputValue(),'150');assert.match(await status().textContent()??'',/读取画布超时/);
 await button('撤销').click();assert.equal(await x().inputValue(),'100','failed reads preserve undo history');
 await quick(canvasImportDocument(project.pages[0],project.sourceSha256,900));await status().filter({hasText:'画布已恢复'}).waitFor();
 assert.equal(await x().inputValue(),'900');assert.equal(await saved().textContent(),'无未保存修改');
 assert.deepEqual(errors,[]);
 const report={newerEditsPreserved:true,inspectorDraftPreserved:true,ongoingDragPreserved:true,latestRequestWins:true,lateErrorsIgnored:true,cancel:true,history:true,reset:true,saveCheckpoint:true,pageIsolation:true,readFailure:true,invalidFile:true,sourceConflict:true,timeout:true,retry:true,errors};
 writeFileSync(join(out,'validation.json'),JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
