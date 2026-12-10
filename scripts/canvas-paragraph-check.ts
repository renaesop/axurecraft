import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import type {Page} from 'playwright-core';

export async function checkCanvasParagraphs(page:Page,out:string):Promise<void> {
 const choose=async(id:string)=>page.locator(`[data-object-id="${id}"]`).click();
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 const control=(label='1.1')=>page.getByLabel('段落对齐 '+label,{exact:true});
 const p=(id='isolated',paragraph=0,content=0)=>page.locator(`#${id} .rp-text`).nth(content).locator('p').nth(paragraph);
 const alignment=async(id='isolated',paragraph=0,content=0)=>p(id,paragraph,content).evaluate(el=>getComputedStyle(el).textAlign);
 const textX=async()=>p('isolated',1).locator('span').evaluate(el=>el.getBoundingClientRect().x);
 const save=async(name:string)=>{const event=page.waitForEvent('download');await button('保存画布').click();await (await event).saveAs(join(out,name));return JSON.parse(readFileSync(join(out,name),'utf8'));};
 await page.getByLabel('页面',{exact:true}).selectOption('paragraph-align');await choose('isolated');
 const baseline=await p().innerHTML();
 assert.equal(await alignment(),'right');assert.equal(await alignment('isolated',1),'center');
 // Check actual inline text positions, not just the inspector's selected option.
 await control('1.2').selectOption('left');const left=await textX();
 await control('1.2').selectOption('center');const center=await textX();
 await control('1.2').selectOption('right');const right=await textX();
 assert.ok(left+10<center&&center+10<right,'rendered text must move across the paragraph');
 await button('撤销').click();assert.equal(await alignment('isolated',1),'center');
 await button('重做').click();assert.equal(await alignment('isolated',1),'right');
 await control('1.2').selectOption('');assert.equal(await alignment('isolated',1),'center');
 await control().selectOption('justify');assert.equal(await alignment(),'justify');assert.equal(await p().innerHTML(),baseline);
 await control().selectOption('');assert.equal(await alignment(),'right');
 await button('撤销').click();assert.equal(await alignment(),'justify');
 // Empty paragraphs and separately positioned text content are independent targets.
 await control('1.3').selectOption('center');assert.equal(await alignment('isolated',2),'center');
 assert.equal(await p('isolated',2).locator('br').count(),1);
 await control('2.1').selectOption('right');assert.equal(await alignment('isolated',0,1),'right');
 assert.equal(await alignment('isolated',1),'center');
 await choose('cell-0');await control().selectOption('right');assert.equal(await alignment('cell-0'),'right');
 await choose('table');await button('锁定对象').click();await choose('cell-0');assert.equal(await control().isDisabled(),true);
 await choose('table');await button('解锁对象').click();
 await choose('entry-check');await page.getByLabel('段落对齐',{exact:false}).selectOption('center');assert.equal(await alignment('entry-check'),'center');
 // Copy bakes the currently displayed styles; later original edits remain independent.
 await choose('isolated');await button('复制对象').click();
 const copy=await page.locator('[data-object-id][aria-pressed=true]').getAttribute('data-object-id');assert.ok(copy);
 assert.equal(await alignment(copy),'justify');
 await choose('isolated');await control().selectOption('left');assert.equal(await alignment(copy),'justify');
 await button('删除对象').click();assert.equal(await page.locator('#isolated').count(),0);
 const deleted=await save('paragraph-deleted.canvas.json');assert.ok(!deleted.paragraphStyles.some((r:{id:string})=>r.id==='isolated'));
 await button('撤销').click();await choose('isolated');assert.equal(await alignment(),'left');
 await button('锁定对象').click();assert.equal(await control().isDisabled(),true);
 const saved=await save('paragraph.canvas.json');assert.equal(saved.schema,'axurecraft-canvas@10');
 assert.deepEqual(saved.paragraphStyles,[
  {id:'isolated',content:0,paragraph:0,align:'left'},
  {id:'isolated',content:0,paragraph:2,align:'center'},
  {id:'isolated',content:1,paragraph:0,align:'right'},
  {id:'cell-0',content:0,paragraph:0,align:'right'},
  {id:'entry-check',content:1,paragraph:0,align:'center'},
 ]);
 assert.equal(await page.getByLabel('保存状态',{exact:true}).textContent(),'无未保存修改');
 await page.getByLabel('页面',{exact:true}).selectOption('session-a');
 await page.getByLabel('页面',{exact:true}).selectOption('paragraph-align');await choose('isolated');
 assert.equal(await alignment(),'left');assert.equal(await control().isDisabled(),true);
 await page.reload();await page.getByLabel('页面',{exact:true}).selectOption('paragraph-align');
 await page.getByLabel('打开画布',{exact:true}).setInputFiles(join(out,'paragraph.canvas.json'));
 await page.getByRole('status').filter({hasText:'画布已恢复'}).waitFor();await choose('isolated');
 assert.equal(await alignment(),'left');assert.equal(await alignment(copy),'justify');assert.equal(await control().isDisabled(),true);
 assert.equal(await p().innerHTML(),baseline);assert.deepEqual(await save('paragraph-again.canvas.json'),saved);
 writeFileSync(join(out,'paragraph-invalid.canvas.json'),JSON.stringify({...saved,paragraphStyles:[{id:'isolated',content:0,paragraph:0,align:'left; color:red'}]}));
 await page.getByLabel('打开画布',{exact:true}).setInputFiles(join(out,'paragraph-invalid.canvas.json'));
 await page.getByRole('status').filter({hasText:'Invalid canvas paragraph alignment'}).waitFor();
 assert.equal(await alignment(),'left');assert.deepEqual(await save('paragraph-after-error.canvas.json'),saved);
}
