import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import type {Page} from 'playwright-core';

export async function checkCanvasTextStyles(page:Page,out:string):Promise<void> {
 await page.getByLabel('页面',{exact:true}).selectOption('text-style');
 const choose=async(id:string)=>page.locator(`[data-object-id="${id}"]`).click();
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 const input=(name:string)=>page.getByLabel(name+' 1.1.1',{exact:true});
 const fill=async(name:string,value:string)=>{await input(name).fill(value);await input(name).press('Enter');};
 const appearance=async(id='isolated',run=0)=>page.locator(`#${id} .rp-text p`).first().locator('span').nth(run).evaluate(el=>{
  const s=getComputedStyle(el);return {font:s.fontFamily,size:s.fontSize,color:s.color,weight:s.fontWeight,style:s.fontStyle,decoration:s.textDecorationLine};
 });
 const save=async(name:string)=>{const event=page.waitForEvent('download');await button('保存画布').click();const file=join(out,name);await (await event).saveAs(file);return JSON.parse(readFileSync(file,'utf8'));};
 await choose('isolated');
 assert.deepEqual(await appearance(),{font:'serif',size:'14px',color:'rgb(18, 52, 86)',weight:'700',style:'normal',decoration:'none'});
 const other=await appearance('isolated',1);
 await fill('字号','999');await page.getByRole('status').filter({hasText:'Invalid canvas text style value'}).waitFor();
 assert.equal((await appearance()).size,'14px');assert.equal(await button('撤销').isDisabled(),true);
 await input('字号').fill('42');await input('字号').press('Escape');
 assert.equal((await appearance()).size,'14px');assert.equal(await button('撤销').isDisabled(),true);
 await fill('字号','24');assert.equal((await appearance()).size,'24px');
 await button('撤销').click();assert.equal((await appearance()).size,'14px');
 await button('重做').click();assert.equal((await appearance()).size,'24px');
 await fill('字体','monospace');await fill('文字颜色','#abcdef');
 await input('字重').selectOption('normal');await input('字形').selectOption('italic');await input('下划线').selectOption('underline');
 assert.deepEqual(await appearance(),{font:'monospace',size:'24px',color:'rgb(171, 205, 239)',weight:'400',style:'italic',decoration:'underline'});
 assert.deepEqual(await appearance('isolated',1),other);
 assert.equal(await page.locator('#isolated .rp-text p').nth(1).textContent(),'第二段落');
 // Blur commits against the old target before selection changes, never the new cell.
 await input('字号').fill('28');await choose('cell-0');
 assert.equal((await appearance()).size,'28px');assert.notEqual((await appearance('cell-0')).size,'28px');
 await fill('文字颜色','#112233');assert.equal((await appearance('cell-0')).color,'rgb(17, 34, 51)');
 await choose('table');await button('锁定对象').click();await choose('cell-0');
 assert.equal(await input('字号').isDisabled(),true);assert.equal(await input('字重').isDisabled(),true);
 await choose('table');await button('解锁对象').click();
 await choose('isolated');await button('恢复原文字样式 1.1.1').click();
 assert.deepEqual(await appearance(),{font:'serif',size:'14px',color:'rgb(18, 52, 86)',weight:'700',style:'normal',decoration:'none'});
 await button('撤销').click();assert.equal((await appearance()).size,'28px');
 // Copy inherits current style; future edits and deletion of the original do not affect it.
 await button('复制对象').click();
 const copy=await page.locator('[data-object-id][aria-pressed=true]').getAttribute('data-object-id');assert.ok(copy);
 assert.equal((await appearance(copy)).size,'28px');
 await choose('isolated');await fill('字号','32');assert.equal((await appearance(copy)).size,'28px');
 await button('删除对象').click();assert.equal(await page.locator('[id="isolated"]').count(),0);
 await button('撤销').click();assert.equal((await appearance()).size,'32px');
 await choose('isolated');await button('锁定对象').click();assert.equal(await input('字号').isDisabled(),true);
 const saved=await save('styles.canvas.json');assert.equal(saved.schema,'axurecraft-canvas@11');
 assert.deepEqual(saved.textStyles,[
  {id:'isolated',content:0,paragraph:0,run:0,css:{'font-size':'32px','font-family':'monospace',color:'#abcdef','font-weight':'normal','font-style':'italic','text-decoration':'underline'}},
  {id:'cell-0',content:0,paragraph:0,run:0,css:{color:'#112233'}},
 ]);
 // Inactive page sessions retain the styles and lock state.
 await page.getByLabel('页面',{exact:true}).selectOption('session-a');
 await page.getByLabel('页面',{exact:true}).selectOption('text-style');await choose('isolated');
 assert.equal((await appearance()).size,'32px');assert.equal(await input('字号').isDisabled(),true);
 await page.reload();await page.getByLabel('页面',{exact:true}).selectOption('text-style');
 await page.getByLabel('打开画布',{exact:true}).setInputFiles(join(out,'styles.canvas.json'));
 await page.getByRole('status').filter({hasText:'画布已恢复'}).waitFor();await choose('isolated');
 assert.equal((await appearance()).size,'32px');assert.equal(await input('字号').isDisabled(),true);
 assert.equal((await appearance(copy)).size,'28px');assert.deepEqual(await appearance('isolated',1),other);
 assert.deepEqual(await save('styles-again.canvas.json'),saved);
 const invalid={...saved,textStyles:[{id:'isolated',content:0,paragraph:0,run:0,css:{color:'url(https://example.invalid/style)'}}]};
 writeFileSync(join(out,'invalid-style.canvas.json'),JSON.stringify(invalid));
 await page.getByLabel('打开画布',{exact:true}).setInputFiles(join(out,'invalid-style.canvas.json'));
 await page.getByRole('status').filter({hasText:'Invalid canvas text style value'}).waitFor();
 assert.equal((await appearance()).color,'rgb(171, 205, 239)');
 assert.deepEqual(await save('styles-after-error.canvas.json'),saved);
}
