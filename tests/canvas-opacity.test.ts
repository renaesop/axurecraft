import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasOpacityCases} from './fixtures/canvas-opacity.ts';
import {canvasOpacityEditable,setCanvasOpacity} from '../src/canvas-opacity.ts';
import {canvasIndex,editCanvas,restoreCanvasState,saveCanvasState,type CanvasState} from '../src/flow-canvas-model.ts';
import {duplicateCanvasObjects,deleteCanvasObjects} from '../src/canvas-objects.ts';
import {setLayerFlag} from '../src/canvas-layer-actions.ts';
const empty:CanvasState={moves:[],texts:[]};
const swatch='opacity-swatch';

test('object opacity changes only object CSS and resets authored values exactly',()=>{
 const [page]=canvasOpacityCases(),before=structuredClone(page);
 for(const opacity of [0,.125,.5,1]){
  const next=setCanvasOpacity(page,empty,swatch,opacity),expected=structuredClone(page);
  expected.widgets.find(w=>w.id===swatch)!.css.opacity=String(opacity);
  assert.deepEqual(next,{moves:[],texts:[],opacities:[{id:swatch,opacity}]});
  assert.deepEqual(editCanvas(page,next),expected);assert.deepEqual(setCanvasOpacity(page,next,swatch,null),empty);
 }
 const state=setCanvasOpacity(page,empty,'entry-check',.25),expected=structuredClone(page);
 expected.widgets.find(w=>w.id==='entry-check')!.css.opacity='0.25';
 // Includes marker/label/source data: only the outer widget's alpha may change.
 assert.deepEqual(editCanvas(page,state),expected);
 const reset=editCanvas(page,setCanvasOpacity(page,state,'entry-check',null));
 assert.equal(Object.hasOwn(canvasIndex(reset).get('entry-check')!.widget.css,'opacity'),false);
 assert.deepEqual(page,before);
});

test('static group members, tables and cells are independently editable, whole groups and dynamic targets are not',()=>{
 const [page]=canvasOpacityCases(),index=canvasIndex(page);
 for(const id of [swatch,'isolated','start','table','cell-0','entry-check','opacity-image','single-select'])assert.equal(canvasOpacityEditable(id,index),true,id);
 for(const id of ['group','dynamic-opacity','frame','missing']){
  assert.equal(canvasOpacityEditable(id,index),false,id);assert.throws(()=>setCanvasOpacity(page,empty,id,.5),/opacity target/);
 }
 let next=setCanvasOpacity(page,empty,'table',.5);next=setCanvasOpacity(page,next,'cell-0',.25);
 const result=canvasIndex(editCanvas(page,next));
 assert.equal(result.get('table')!.widget.css.opacity,'0.5');assert.equal(result.get('cell-0')!.widget.css.opacity,'0.25');assert.equal(result.get('cell-1')!.widget.css.opacity,undefined);
 const dynamic=structuredClone(page);canvasIndex(dynamic).get('group')!.widget.states=[];
 assert.equal(canvasOpacityEditable('start',canvasIndex(dynamic)),false);
 assert.throws(()=>setCanvasOpacity(dynamic,empty,'start',.5),/opacity target/);
 const complex=structuredClone(page);canvasIndex(complex).get('group')!.widget.kind='control';
 assert.equal(canvasOpacityEditable('start',canvasIndex(complex)),false);
});

test('opacity preserves other edit records and immutable input, including replay after locking',()=>{
 const [page]=canvasOpacityCases();
 const initial:CanvasState={moves:[{id:'isolated',x:700,y:40}],texts:[{id:'isolated',content:0,paragraph:0,run:0,text:'changed'}],sizes:[{id:swatch,width:140,height:90}],textStyles:[{id:'isolated',content:0,paragraph:0,run:0,css:{color:'#abcdef'}}],paragraphStyles:[{id:'isolated',content:0,paragraph:0,align:'right'}],tables:[{id:'table',rowHeights:[50,60],columnWidths:[110,160]}]};
 const snapshot=structuredClone(initial),state=setCanvasOpacity(page,initial,swatch,.333);
 assert.deepEqual(state,{...initial,opacities:[{id:swatch,opacity:.333}]});
 const locked=setLayerFlag(page,state,[swatch],'locked',true);
 assert.equal(canvasIndex(editCanvas(page,locked)).get(swatch)!.widget.css.opacity,'0.333');
 for(const [lock,id] of [[swatch,swatch],['group','start'],['cell-0','table'],['table','cell-0']]){
  const s=setLayerFlag(page,empty,[lock],'locked',true),before=structuredClone(s);
  assert.throws(()=>setCanvasOpacity(page,s,id,.1),/Unlock/);assert.throws(()=>setCanvasOpacity(page,s,id,null),/Unlock/);assert.deepEqual(s,before);
 }
 assert.deepEqual(initial,snapshot);
});

test('copies bake independent opacity and deletion clears removed objects and dependent connectors',()=>{
 const [page]=canvasOpacityCases();let n=0;
 let state=setCanvasOpacity(page,empty,swatch,.5);state=setCanvasOpacity(page,state,'entry-check',.4);
 const copy=duplicateCanvasObjects(page,state,[swatch],()=> 'opacity-copy-'+n++);
 const changed=setCanvasOpacity(page,copy.state,swatch,.2);
 assert.equal(canvasIndex(editCanvas(page,changed)).get(copy.ids[0])!.widget.css.opacity,'0.5');
 const removed=deleteCanvasObjects(page,changed,[swatch,'entry']);
 assert.deepEqual(removed.opacities,[]);assert.equal(canvasIndex(editCanvas(page,removed)).get(copy.ids[0])!.widget.css.opacity,'0.5');
 const child=setCanvasOpacity(page,empty,'start',.1),group=duplicateCanvasObjects(page,child,['group'],()=> 'opacity-group-'+n++);
 const changedGroup=setCanvasOpacity(page,group.state,'start',.7),copiedGroup=canvasIndex(editCanvas(page,changedGroup)).get(group.ids[0])!.widget;
 const copiedChild=copiedGroup.children!.find(w=>w.source.guid==='start')!;
 assert.notEqual(copiedChild.id,'start');assert.equal(copiedChild.css.opacity,'0.1');
 assert.equal(canvasIndex(editCanvas(page,changedGroup)).get('start')!.widget.css.opacity,'0.7');
 const deleted=deleteCanvasObjects(page,child,['group']);assert.deepEqual(deleted.opacities,[]);
});

test('current version saves opacity with literal records, locks and old version 8 tracks survive migration',()=>{
 const [page]=canvasOpacityCases();let state=setCanvasOpacity(page,empty,swatch,0);
 state=setLayerFlag(page,state,[swatch],'locked',true);
 const saved=saveCanvasState(page,'sha',state);assert.equal(saved.schema,'axurecraft-canvas@11');assert.deepEqual(saved.opacities,[{id:'opacity-swatch',opacity:0}]);
 const restored=restoreCanvasState(JSON.stringify(saved),page,'sha');assert.deepEqual(restored,state);assert.deepEqual(saveCanvasState(page,'sha',restored),saved);
 const legacy={schema:'axurecraft-canvas@8',sourceSha256:'sha',pageId:'opacity',baseline:JSON.stringify(page),moves:[],texts:[],sizes:[],tables:[{id:'table',rowHeights:[45,65],columnWidths:[100,160]}],paragraphStyles:[{id:'isolated',content:0,paragraph:0,align:'right'}]};
 const previous=restoreCanvasState(JSON.stringify(legacy),page,'sha');
 assert.deepEqual(previous,{moves:[],texts:[],tables:[{id:'table',rowHeights:[45,65],columnWidths:[100,160]}],paragraphStyles:[{id:'isolated',content:0,paragraph:0,align:'right'}]});
 assert.equal(canvasIndex(editCanvas(page,previous)).get(swatch)!.widget.css.opacity,'0.8');
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),page,'other'),/conflict/);
 const changed=structuredClone(page);changed.widgets[0].x++;
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),changed,'sha'),/conflict/);
});

test('invalid commands and malformed saved opacities fail atomically',()=>{
 const [page]=canvasOpacityCases(),before=structuredClone(page),state=setCanvasOpacity(page,empty,swatch,.5),snapshot=structuredClone(state);
 for(const opacity of [-.01,1.01,NaN,Infinity,-Infinity,'0.5','50%',{},undefined])assert.throws(()=>setCanvasOpacity(page,state,swatch,opacity as number));
 const saved=saveCanvasState(page,'sha',state),good={id:swatch,opacity:.25};
 for(const opacities of [null,{},[null],[{}],[{...good,id:'missing'}],[{...good,id:'group'}],[{...good,id:'dynamic-opacity'}],[good,good],[good,{id:'table',opacity:-1}],[{...good,opacity:'0.5'}],[{...good,opacity:null}]]){
  assert.throws(()=>restoreCanvasState(JSON.stringify({...saved,opacities}),page,'sha'));
 }
 assert.deepEqual(state,snapshot);assert.deepEqual(page,before);
});
