import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasParagraphCase} from './fixtures/canvas-paragraph.ts';
import {canvasIndex,editCanvas,saveCanvasState,restoreCanvasState,type CanvasState} from '../src/flow-canvas-model.ts';

import {setCanvasParagraphAlignment,type ParagraphAlignment,type ParagraphTarget} from '../src/canvas-paragraph.ts';
import {setLayerFlag} from '../src/canvas-layer-actions.ts';
import {duplicateCanvasObjects,deleteCanvasObjects} from '../src/canvas-objects.ts';
const paragraph=(page:ReturnType<typeof canvasParagraphCase>,t:ParagraphTarget=target)=>{
 const c=canvasIndex(page).get(t.id)!.widget.content[t.content];assert.equal(c.kind,'text');if(c.kind!=='text')throw new Error('Expected text');return c.paragraphs[t.paragraph];
};
const target={id:'isolated',content:0,paragraph:0};
test('paragraph alignment overrides only the target paragraph, preserving runs and baseline',()=>{
 const page=canvasParagraphCase(),before=structuredClone(page);
 const state={moves:[],texts:[],paragraphStyles:[{...target,align:'center'}]};
 const result=editCanvas(page,state as CanvasState);
 const content=canvasIndex(result).get('isolated')!.widget.content[0];assert.equal(content.kind,'text');if(content.kind!=='text')return;
 assert.deepEqual(content.paragraphs[0].css,{'line-height':'24px','margin-left':'8px','text-align':'center'});
 const expected=structuredClone(page),text=expected.widgets.find(w=>w.id==='isolated')!.content[0];
 if(text.kind==='text')text.paragraphs[0].css={'line-height':'24px','margin-left':'8px','text-align':'center'};
 assert.deepEqual(result,expected);assert.deepEqual(page,before);
});

test('paragraph commands reset authored alignment and preserve text, positions and run styles',()=>{
 const page=canvasParagraphCase();
 const original:CanvasState={moves:[{id:'isolated',x:600,y:80}],texts:[{...target,run:0,text:'edited'}],textStyles:[{...target,run:0,css:{color:'#abcdef'}}]};
 const before=structuredClone(original);
 for(const align of ['left','center','right','justify'] as const){
  const next=setCanvasParagraphAlignment(page,original,target,align);
  assert.deepEqual(next.paragraphStyles,[{...target,align}]);
  assert.deepEqual(restoreCanvasState(JSON.stringify(saveCanvasState(page,'sha',next)),page,'sha'),next);
  assert.equal(paragraph(editCanvas(page,next)).css['text-align'],align);
  assert.deepEqual(paragraph(editCanvas(page,next)).runs[0],{text:'edited',css:{fontWeight:'bold',color:'#abcdef'},link:{behaviors:[]}});
  assert.equal(canvasIndex(editCanvas(page,next)).get('isolated')!.widget.x,600);
  assert.deepEqual(setCanvasParagraphAlignment(page,next,target,null),original);
 }
 assert.deepEqual(original,before);
 let state=setCanvasParagraphAlignment(page,original,target,'justify');
 state=setCanvasParagraphAlignment(page,state,{...target,paragraph:1},'left');
 state=setCanvasParagraphAlignment(page,state,target,null);
 assert.deepEqual(state.paragraphStyles,[{...target,paragraph:1,align:'left'}]);
 assert.equal(paragraph(editCanvas(page,state)).css.textAlign,'right');
});

test('paragraph editing covers empty paragraphs, independent contents, cells and connector labels',()=>{
 const page=canvasParagraphCase(),empty={moves:[],texts:[]};
 const edge=canvasIndex(page).get('entry-check')!.widget;
 for(const t of [{...target,paragraph:2},{...target,content:1},{id:'cell-0',content:0,paragraph:0},{id:'entry-check',content:edge.content.findIndex(c=>c.kind==='text'),paragraph:0}]){
  const next=setCanvasParagraphAlignment(page,empty,t,'right');
  assert.equal(paragraph(editCanvas(page,next),t).css['text-align'],'right');
 }
 const emptyResult=editCanvas(page,setCanvasParagraphAlignment(page,empty,{...target,paragraph:2},'center'));
 assert.deepEqual(paragraph(emptyResult,{...target,paragraph:2}).runs,[]);
 for(const [locked,id] of [['isolated','isolated'],['table','cell-0'],['group','start']]){
  const state=setLayerFlag(page,empty,[locked],'locked',true),snapshot=structuredClone(state);
  assert.throws(()=>setCanvasParagraphAlignment(page,state,{...target,id},'center'),/Unlock/);
  assert.deepEqual(state,snapshot);
 }
 const dynamic=structuredClone(page);canvasIndex(dynamic).get('group')!.widget.states=[];
 assert.throws(()=>setCanvasParagraphAlignment(dynamic,empty,{...target,id:'start'},'center'),/paragraph target/);
});

test('copies retain independent paragraph styles and delete removes descendant references',()=>{
 const page=canvasParagraphCase(),empty={moves:[],texts:[]};let n=0;
 const state=setCanvasParagraphAlignment(page,empty,target,'center');
 const copy=duplicateCanvasObjects(page,state,['isolated'],()=> 'paragraph-copy-'+n++),copyTarget={...target,id:copy.ids[0]};
 let next=setCanvasParagraphAlignment(page,copy.state,target,'left');
 assert.equal(paragraph(editCanvas(page,next),copyTarget).css['text-align'],'center');
 next=deleteCanvasObjects(page,next,['isolated']);assert.equal(next.paragraphStyles?.length??0,0);
 assert.equal(paragraph(editCanvas(page,next),copyTarget).css['text-align'],'center');
 const expected=structuredClone(paragraph(editCanvas(page,copy.state),copyTarget).runs);
 assert.deepEqual(paragraph(editCanvas(page,next),copyTarget).runs,expected);
 const child=setCanvasParagraphAlignment(page,empty,{...target,id:'start'},'right');
 const removed=deleteCanvasObjects(page,child,['group']);assert.equal(removed.paragraphStyles?.length??0,0);assert.doesNotThrow(()=>editCanvas(page,removed));
});

test('current documents persist paragraph alignment and locks and reads literal version 6 text styles',()=>{
 const page=canvasParagraphCase();let state=setCanvasParagraphAlignment(page,{moves:[],texts:[]},target,'justify');
 state=setLayerFlag(page,state,['isolated'],'locked',true);
 const saved=saveCanvasState(page,'sha',state);assert.equal(saved.schema,'axurecraft-canvas@11');
 assert.deepEqual(saved.paragraphStyles,[{id:'isolated',content:0,paragraph:0,align:'justify'}]);
 const restored=restoreCanvasState(JSON.stringify(saved),page,'sha');assert.deepEqual(restored,state);
 assert.equal(paragraph(editCanvas(page,restored)).css['text-align'],'justify');
 assert.deepEqual(saveCanvasState(page,'sha',restored),saved);
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),page,'different'),/conflict/);
 const changedPage=structuredClone(page);changedPage.widgets[0].x++;
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),changedPage,'sha'),/conflict/);
 const legacy={schema:'axurecraft-canvas@6',sourceSha256:'sha',pageId:page.id,baseline:JSON.stringify(page),moves:[],texts:[],sizes:[],textStyles:[{...target,run:0,css:{color:'#aabbcc'}}]};
 const previous=restoreCanvasState(JSON.stringify(legacy),page,'sha');
 assert.deepEqual(previous,{moves:[],texts:[],textStyles:[{...target,run:0,css:{color:'#aabbcc'}}]});
 assert.equal(paragraph(editCanvas(page,previous)).runs[0].css.color,'#aabbcc');
 assert.equal(paragraph(editCanvas(page,previous)).css.textAlign,'right');
});

test('invalid paragraph commands and persisted targets fail without changing the current document',()=>{
 const page=canvasParagraphCase(),before=structuredClone(page),state=setCanvasParagraphAlignment(page,{moves:[],texts:[]},target,'center'),snapshot=structuredClone(state);
 for(const align of ['',undefined,{},['left'],0,'start','CENTER','left; color:red','url(https://example.invalid/style)']){
  assert.throws(()=>setCanvasParagraphAlignment(page,state,target,align as ParagraphAlignment),/paragraph alignment/);
 }
 const record={...target,align:'left'},saved=saveCanvasState(page,'sha',state);
 for(const paragraphStyles of [null,{},[null],[{}],[{...record,id:'missing'}],[{...record,content:-1}],[{...record,content:99}],[{...record,paragraph:99}],[{...record,paragraph:0.5}],[{...record,paragraph:'0'}],[{...record,align:'inherit'}],[record,record]]){
  assert.throws(()=>restoreCanvasState(JSON.stringify({...saved,paragraphStyles}),page,'sha'));
 }
 assert.deepEqual(state,snapshot);assert.deepEqual(page,before);
});
