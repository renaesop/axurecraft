import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasBatchSizeCases} from './fixtures/canvas-batch-size.ts';
import {resizeSelection,canvasSelectionResizable} from '../src/canvas-selection.ts';
import {canvasIndex,editCanvas,resizeCanvasBatch,saveCanvasState,restoreCanvasState,type CanvasState} from '../src/flow-canvas-model.ts';
import {duplicateCanvasObjects,deleteCanvasObjects} from '../src/canvas-objects.ts';
import {setLayerFlag} from '../src/canvas-layer-actions.ts';

const empty={moves:[],texts:[]},ids=['arrange-0','arrange-1','arrange-2'];
const bounds=(page:ReturnType<typeof canvasBatchSizeCases>[number],id:string)=>{const w=canvasIndex(page).get(id)!.widget;return [w.x,w.y,w.width,w.height];};
test('batch width and height preserve each other, positions, source and unselected objects',()=>{
 const [page]=canvasBatchSizeCases(),before=structuredClone(page);
 const wide=resizeSelection(page,empty,ids,'width',120.5),result=editCanvas(page,wide);
 assert.deepEqual(ids.map(id=>bounds(result,id)),[[-80,20,120.5,30],[40,80,120.5,40],[200,140,120.5,50]]);
 const expected=structuredClone(page);for(const w of expected.widgets)if(ids.includes(w.id))w.width=120.5;
 assert.deepEqual(result,expected);
 const tall=resizeSelection(page,wide,ids,'height',75);
 assert.deepEqual(ids.map(id=>bounds(editCanvas(page,tall),id)),[[-80,20,120.5,75],[40,80,120.5,75],[200,140,120.5,75]]);
 assert.deepEqual(page,before);assert.deepEqual(wide.sizes,ids.map(id=>({id,width:120.5,height:({ 'arrange-0':30,'arrange-1':40,'arrange-2':50 })[id]})));
});

test('batch sizes deduplicate selected ancestors and preserve explicit child overrides and connector ends',()=>{
 const [page]=canvasBatchSizeCases();
 const previous:CanvasState={moves:[{id:'nested-a',x:15,y:25}],texts:[],sizes:[{id:'nested-a',width:50,height:35}]};
 let state=resizeSelection(page,previous,['batch-group','nested-a','batch-group','arrange-0'],'width',400);
 let result=editCanvas(page,state);
 assert.deepEqual(bounds(result,'batch-group'),[500,300,400,100]);
 assert.deepEqual(bounds(result,'nested-a'),[30,25,100,35]);
 assert.deepEqual(bounds(result,'nested-b'),[200,40,120,20]);
 assert.deepEqual(bounds(result,'arrange-0'),[-80,20,400,30]);
 assert.deepEqual(canvasIndex(result).get('batch-edge')!.widget.connection!.geometry!.start,{x:630,y:342.5});
 assert.deepEqual(canvasIndex(result).get('batch-edge')!.widget.connection!.geometry!.end,{x:750,y:335});
 state=resizeSelection(page,state,['batch-group','arrange-0'],'height',200);result=editCanvas(page,state);
 assert.deepEqual(bounds(result,'nested-a'),[30,50,100,70]);
 assert.deepEqual(bounds(result,'nested-b'),[200,80,120,40]);
 assert.deepEqual(canvasIndex(result).get('batch-edge')!.widget.connection!.geometry!.start,{x:630,y:385});
 assert.deepEqual(canvasIndex(result).get('batch-edge')!.widget.connection!.geometry!.end,{x:750,y:335});
 assert.deepEqual(previous,{moves:[{id:'nested-a',x:15,y:25}],texts:[],sizes:[{id:'nested-a',width:50,height:35}]});
});

test('mixed parent selections keep local positions and preserve other canvas edits through save and restore',()=>{
 const [page]=canvasBatchSizeCases();
 const state:CanvasState={moves:[{id:'arrange-0',x:-50,y:25}],texts:[{id:'arrange-0',content:0,paragraph:0,run:0,text:'changed'}],textStyles:[{id:'arrange-0',content:0,paragraph:0,run:0,css:{color:'#abcdef'}}],paragraphStyles:[{id:'arrange-0',content:0,paragraph:0,align:'right'}],tables:[{id:'table',rowHeights:[45,65],columnWidths:[100,160]}]};
 const before=structuredClone(state),next=resizeSelection(page,state,['arrange-0','nested-a'],'width',100);
 const edited=editCanvas(page,next);
 assert.deepEqual(bounds(edited,'arrange-0'),[-50,25,100,30]);assert.deepEqual(bounds(edited,'nested-a'),[10,20,100,30]);
 assert.deepEqual(next.texts,state.texts);assert.deepEqual(next.textStyles,state.textStyles);assert.deepEqual(next.paragraphStyles,state.paragraphStyles);assert.deepEqual(next.tables,state.tables);
 const saved=saveCanvasState(page,'sha',next);assert.equal(saved.schema,'axurecraft-canvas@11');
 assert.deepEqual(saved.sizes,[{id:'arrange-0',width:100,height:30},{id:'nested-a',width:100,height:30}]);
 const restored=restoreCanvasState(JSON.stringify(saved),page,'sha');assert.deepEqual(restored,next);assert.deepEqual(saveCanvasState(page,'sha',restored),saved);
 assert.deepEqual(state,before);
});

test('invalid or read-only selections reject the whole batch including a later connector failure',()=>{
 const [page,legacy]=canvasBatchSizeCases(),before=structuredClone(page);
 for(const selected of [[],['missing'],['arrange-0','rotated'],['arrange-0','table'],['arrange-0','cell-0'],['arrange-0','entry-check']]){
  assert.equal(canvasSelectionResizable(selected,canvasIndex(page)),false);
  assert.throws(()=>resizeSelection(page,empty,selected,'width',100));
 }
 for(const [axis,value] of [['other',100],['width',0],['width',-1],['width',NaN],['height',Infinity],['width','100']] as const)assert.throws(()=>resizeSelection(page,empty,ids,axis as 'width',value as number));
 for(const [locked,selected] of [['arrange-1',ids],['batch-group',['arrange-0','nested-a']],['nested-a',['arrange-0','batch-group']]] as [string,string[]][]){
  const state=setLayerFlag(page,empty,[locked],'locked',true),snapshot=structuredClone(state);
  assert.throws(()=>resizeSelection(page,state,selected,'width',100),/Unlock/);assert.deepEqual(state,snapshot);
 }
 const initial:CanvasState={moves:[],texts:[],sizes:[{id:'arrange-0',width:50,height:30}]},snapshot=structuredClone(initial),legacyBefore=structuredClone(legacy);
 assert.throws(()=>resizeSelection(legacy,initial,['arrange-0','entry'],'width',100),/Regenerate/);
 assert.deepEqual(initial,snapshot);assert.deepEqual(legacy,legacyBefore);assert.deepEqual(page,before);
});

test('copy and deletion retain independent batch dimensions without stale size references',()=>{
 const [page]=canvasBatchSizeCases(),state=resizeSelection(page,empty,ids,'width',100);let n=0;
 const copy=duplicateCanvasObjects(page,state,ids,()=> 'batch-copy-'+n++);
 const changed=resizeSelection(page,copy.state,ids,'width',150);
 assert.deepEqual(copy.ids.map(id=>bounds(editCanvas(page,changed),id).slice(2)),[[100,30],[100,40],[100,50]]);
 const deleted=deleteCanvasObjects(page,changed,ids);
 assert.equal(deleted.sizes!.some(s=>ids.includes(s.id)),false);assert.doesNotThrow(()=>editCanvas(page,deleted));
});


test('the shared size transaction rejects overlapping targets and preserves single-object resize failures',()=>{
 const [page]=canvasBatchSizeCases(),before=structuredClone(page);
 for(const ids of [['batch-group','nested-a'],['arrange-0','arrange-0']]){
  assert.throws(()=>resizeCanvasBatch(page,empty,ids.map(id=>({size:{id,width:100,height:100}}))),/Overlapping/);
 }
 assert.throws(()=>resizeCanvasBatch(page,empty,[{size:{id:'arrange-0',width:0,height:100}}]));
 assert.deepEqual(page,before);assert.deepEqual(empty,{moves:[],texts:[]});
});
