import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasTextStyleCase} from './fixtures/canvas-text-style.ts';
import {canvasIndex,editCanvas,saveCanvasState,restoreCanvasState,saveCanvas,type CanvasState} from '../src/flow-canvas-model.ts';
import {setCanvasTextStyle,type TextStylePatch} from '../src/canvas-text-style.ts';
import {setLayerFlag} from '../src/canvas-layer-actions.ts';
import {duplicateCanvasObjects,deleteCanvasObjects} from '../src/canvas-objects.ts';
import {canvasSessionDirty} from '../src/canvas-session.ts';

const empty={moves:[],texts:[]},target={id:'isolated',content:0,paragraph:0,run:0};
const run=(page:ReturnType<typeof canvasTextStyleCase>,id='isolated')=>{
 const c=canvasIndex(page).get(id)!.widget.content[0];assert.equal(c.kind,'text');if(c.kind!=='text')throw new Error('Expected text');return c.paragraphs[0].runs[0];
};

test('canvas applies a text-run style without changing adjacent runs, links or baseline',()=>{
 const page=canvasTextStyleCase(),before=structuredClone(page);
 const state={moves:[],texts:[],textStyles:[{id:'isolated',content:0,paragraph:0,run:0,css:{'font-size':'24px','font-weight':'normal',color:'#abcdef'}}]};
 const result=canvasIndex(editCanvas(page,state as CanvasState)).get('isolated')!.widget;
 const text=result.content[0];assert.equal(text.kind,'text');if(text.kind!=='text')return;
 assert.deepEqual(text.paragraphs[0].runs[0],{text:'样式编辑',css:{'font-size':'24px','font-weight':'normal',color:'#abcdef'},link:{behaviors:[]}});
 assert.deepEqual(text.paragraphs[0].runs[1],{text:'保留混合样式',css:{'font-size':'18px','font-style':'italic','text-decoration':'line-through'}});
 assert.deepEqual(page,before);
 const expected=structuredClone(before),c=expected.widgets.find(w=>w.id==='isolated')!.content[0];
 if(c.kind==='text')c.paragraphs[0].runs[0].css={'font-size':'24px','font-weight':'normal',color:'#abcdef'};
 assert.deepEqual(editCanvas(page,state as CanvasState),expected,'all other model fields remain unchanged');
});

test('style transactions preserve unrelated state and support per-property and full reset',()=>{
 const page=canvasTextStyleCase();
 let state=setCanvasTextStyle(page,empty,target,{'font-family':'Arial, sans-serif','font-size':'24px',color:'#abcdef','font-weight':'normal','font-style':'italic','text-decoration':'underline'});
 assert.deepEqual(run(editCanvas(page,state)).css,{'font-family':'Arial, sans-serif','font-size':'24px',color:'#abcdef','font-weight':'normal','font-style':'italic','text-decoration':'underline'});
 const snapshot=structuredClone(state);
 state=setCanvasTextStyle(page,state,target,{'font-weight':''});
 assert.equal(run(editCanvas(page,state)).css.fontWeight,'bold');
 assert.equal(run(editCanvas(page,state)).css['font-size'],'24px');
 assert.equal(snapshot.textStyles![0].css['font-weight'],'normal');
 state=setCanvasTextStyle(page,state,target,null);assert.deepEqual(state,empty);
 assert.deepEqual(editCanvas(page,state),editCanvas(page,empty));
 assert.equal(canvasSessionDirty({history:[empty,state],cursor:1,saved:empty}),false);
 const changed=setCanvasTextStyle(page,{moves:[{id:'isolated',x:700,y:90}],texts:[{...target,text:'changed'}]},target,{'font-size':'32px'});
 assert.equal(run(editCanvas(page,changed)).text,'changed');
 assert.equal(canvasIndex(editCanvas(page,changed)).get('isolated')!.widget.x,700);
 assert.equal(run(editCanvas(page,setCanvasTextStyle(page,empty,target,{'font-family':"'DIN 1451', 微软雅黑, sans-serif"}))).css['font-family'],"'DIN 1451', 微软雅黑, sans-serif");
});

test('text styles support table cells and connector labels, but reject locked and dynamic targets',()=>{
 const page=canvasTextStyleCase();
 assert.equal(run(editCanvas(page,setCanvasTextStyle(page,empty,{...target,id:'cell-0'},{color:'#aabbcc'})),'cell-0').css.color,'#aabbcc');
 const edge=canvasIndex(page).get('entry-check')!.widget,content=edge.content.findIndex(c=>c.kind==='text');
 assert.ok(content>=0);
 assert.doesNotThrow(()=>setCanvasTextStyle(page,empty,{...target,id:'entry-check',content},{'font-size':'20px'}));
 for(const [locked,id] of [['isolated','isolated'],['table','cell-0'],['group','start']]){
  const state=setLayerFlag(page,empty,[locked],'locked',true),before=structuredClone(state);
  assert.throws(()=>setCanvasTextStyle(page,state,{...target,id},{'font-size':'20px'}),/Unlock/);
  assert.deepEqual(state,before);
 }
 const dynamic=structuredClone(page);canvasIndex(dynamic).get('group')!.widget.states=[];
 assert.throws(()=>setCanvasTextStyle(dynamic,empty,{...target,id:'start'},{color:'#123456'}),/target/);
});

test('copy bakes independent styles and deletion clears style references including descendants',()=>{
 const page=canvasTextStyleCase();let state=setCanvasTextStyle(page,empty,target,{'font-size':'30px'}),n=0;
 const copy=duplicateCanvasObjects(page,state,['isolated'],()=> 'style-copy-'+n++);
 assert.equal(run(editCanvas(page,copy.state),copy.ids[0]).css['font-size'],'30px');
 state=setCanvasTextStyle(page,copy.state,target,{'font-size':'40px'});
 assert.equal(run(editCanvas(page,state),copy.ids[0]).css['font-size'],'30px');
 state=deleteCanvasObjects(page,state,['isolated']);assert.equal(state.textStyles?.length??0,0);
 assert.equal(run(editCanvas(page,state),copy.ids[0]).css['font-size'],'30px');
 const groupStyle=setCanvasTextStyle(page,empty,{...target,id:'start'},{color:'#abcdef'});
 assert.doesNotThrow(()=>editCanvas(page,deleteCanvasObjects(page,groupStyle,['group'])));
});

test('current documents persist text styles and locks, reject conflicts, and read versions 1–6',()=>{
 const page=canvasTextStyleCase();let state=setCanvasTextStyle(page,empty,target,{color:'#abcdef'});
 state=setLayerFlag(page,state,['isolated'],'locked',true);
 const saved=saveCanvasState(page,'sha',state);assert.equal(saved.schema,'axurecraft-canvas@10');
 assert.deepEqual(saved.textStyles,[{...target,css:{color:'#abcdef'}}]);
 const restored=restoreCanvasState(JSON.stringify(saved),page,'sha');assert.deepEqual(restored,state);
 assert.deepEqual(saveCanvasState(page,'sha',restored),saved);
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),page,'different'),/conflict/);
 for(const version of [2,3,4,5,6]){
  const legacy={schema:'axurecraft-canvas@'+version,sourceSha256:'sha',pageId:page.id,baseline:JSON.stringify(page),moves:[],texts:[],sizes:[]};
  assert.deepEqual(restoreCanvasState(JSON.stringify(legacy),page,'sha'),empty);
 }
 assert.deepEqual(restoreCanvasState(JSON.stringify(saveCanvas(page,'sha',[])),page,'sha'),empty);
});

test('invalid style values, targets and imported records fail atomically',()=>{
 const page=canvasTextStyleCase(),before=structuredClone(page),state=setCanvasTextStyle(page,empty,target,{color:'#abcdef'}),snapshot=structuredClone(state);
 for(const css of [{'font-size':'0px'},{'font-size':'513px'},{'font-size':'Infinitypx'},{color:'red; background:url(https://example.com)'},{'font-family':'Arial; color:red'},{'font-family':'Arial,,serif'},{'font-family':'123'},{'font-family':'Arial 123'},{'font-weight':'url(x)'},{position:'absolute'}]){
  assert.throws(()=>setCanvasTextStyle(page,state,target,css as TextStylePatch),/style value/);
 }
 const saved=saveCanvasState(page,'sha',state);
 for(const textStyles of [null,{},[null],[{...target,css:{}}],[{...target,css:[]}],[{...target,css:{color:123}}],[{...target,css:{color:'#abcdef'}},{...target,css:{color:'#123456'}}],[{...target,id:'missing',css:{color:'#abcdef'}}],[{...target,run:99,css:{color:'#abcdef'}}],[{...target,paragraph:-1,css:{color:'#abcdef'}}]]){
  assert.throws(()=>restoreCanvasState(JSON.stringify({...saved,textStyles}),page,'sha'));
 }
 assert.deepEqual(state,snapshot);assert.deepEqual(page,before);
});
