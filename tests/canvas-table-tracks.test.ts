import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasTableTracksCase} from './fixtures/canvas-table-tracks.ts';
import {canvasIndex,editCanvas,saveCanvasState,restoreCanvasState,type CanvasState} from '../src/flow-canvas-model.ts';

import {setCanvasTableTrack,resetCanvasTableTracks,canvasTableEditable,type TableAxis} from '../src/canvas-table-tracks.ts';
import {duplicateCanvasObjects,deleteCanvasObjects} from '../src/canvas-objects.ts';
import {setLayerFlag} from '../src/canvas-layer-actions.ts';

test('table tracks resize all cells and preserve identities, content, borders and source',()=>{
 const page=canvasTableTracksCase(),before=structuredClone(page);
 const state={moves:[],texts:[],tables:[{id:'table',rowHeights:[40,60],columnWidths:[100,150]}]};
 const result=editCanvas(page,state as CanvasState),table=canvasIndex(result).get('table')!.widget;
 assert.deepEqual([table.x,table.y,table.width,table.height],[100,80,250,100]);
 assert.deepEqual(table.children!.map(w=>[w.id,w.x,w.y,w.width,w.height]),[
  ['cell-0',0,0,100,40],['cell-1',100,0,150,40],['cell-2',0,40,100,60],['cell-3',100,40,150,60],
 ]);
 for(const [i,cell] of table.children!.entries()){
  const original=before.widgets[0].children![i];
  assert.deepEqual({...cell,x:original.x,y:original.y,width:original.width,height:original.height},original);
 }
 assert.deepEqual(page,before);
});

test('table and cell attachments follow track sizes in parent coordinates while free ends stay fixed',()=>{
 const page=canvasTableTracksCase();let state=setCanvasTableTrack(page,{moves:[],texts:[]},'table','columnWidths',0,100);
 state=setCanvasTableTrack(page,state,'table','columnWidths',1,150);
 state=setCanvasTableTrack(page,state,'table','rowHeights',0,40);
 state=setCanvasTableTrack(page,state,'table','rowHeights',1,60);
 let index=canvasIndex(editCanvas(page,state));
 assert.deepEqual(index.get('table-edge')!.widget.connection!.geometry!.start,{x:350,y:130});
 assert.deepEqual(index.get('cell-edge')!.widget.connection!.geometry!.start,{x:350,y:150});
 assert.deepEqual(index.get('cell-edge')!.widget.connection!.geometry!.end,{x:370,y:200});
 assert.deepEqual(index.get('table-edge')!.widget.connection!.start,{target:'table',port:2});
 assert.deepEqual(index.get('table-edge')!.widget.connection!.end,{});
 state=setCanvasTableTrack(page,state,'nested-table','columnWidths',0,110);
 state=setCanvasTableTrack(page,state,'nested-table','rowHeights',0,40);
 index=canvasIndex(editCanvas(page,state));
 assert.deepEqual(index.get('nested-cell-3')!.absolute,{x:530,y:370});
 assert.deepEqual(index.get('nested-edge')!.widget.connection!.geometry!.start,{x:650,y:395});
 assert.deepEqual(index.get('nested-edge')!.widget.connection!.geometry!.end,{x:700,y:450});
 assert.deepEqual(index.get('nested-edge')!.widget.connection!.geometry!.points,[{x:660,y:395},{x:660,y:410},{x:680,y:410},{x:680,y:450}]);
 const moved=editCanvas(page,{...state,moves:[{id:'group',x:420,y:340}]});
 assert.deepEqual(canvasIndex(moved).get('nested-edge')!.widget.connection!.geometry!.start,{x:670,y:435});
 assert.deepEqual(canvasIndex(moved).get('nested-edge')!.widget.connection!.geometry!.end,{x:700,y:450});
 const stale=structuredClone(page);stale.widgets[0].children!.forEach(c=>{c.x=0;c.y=0;c.width=1;c.height=1;});
 const repaired=canvasIndex(editCanvas(stale,state));
 assert.deepEqual(repaired.get('cell-edge')!.widget.connection!.geometry!.start,{x:350,y:150},'use authored tracks as the original visual bounds');
});

test('table commands preserve text styles and reset only the selected table, including fractional tracks',()=>{
 const page=canvasTableTracksCase();
 const original:CanvasState={moves:[{id:'table',x:120,y:90}],texts:[{id:'cell-0',content:0,paragraph:0,run:0,text:'edited'}],textStyles:[{id:'cell-0',content:0,paragraph:0,run:0,css:{color:'#abcdef'}}],paragraphStyles:[{id:'cell-0',content:0,paragraph:0,align:'right'}]};
 let state=setCanvasTableTrack(page,original,'table','rowHeights',0,40.5);
 state=setCanvasTableTrack(page,state,'nested-table','columnWidths',0,100.25);
 const index=canvasIndex(editCanvas(page,state));assert.equal(index.get('table')!.widget.height,90.5);assert.equal(index.get('nested-table')!.widget.width,220.25);
 const text=index.get('cell-0')!.widget.content[0];assert.equal(text.kind,'text');if(text.kind==='text'){
  assert.equal(text.paragraphs[0].runs[0].text,'edited');assert.equal(text.paragraphs[0].runs[0].css.color,'#abcdef');assert.equal(text.paragraphs[0].css['text-align'],'right');
 }
 state=resetCanvasTableTracks(page,state,'table');assert.deepEqual(state.tables,[{id:'nested-table',rowHeights:[30,50],columnWidths:[100.25,120]}]);
 assert.deepEqual(resetCanvasTableTracks(page,state,'nested-table'),original);
});

test('copy bakes table tracks and deletion clears root and nested table edit references',()=>{
 const page=canvasTableTracksCase();let state=setCanvasTableTrack(page,{moves:[],texts:[]},'table','columnWidths',0,100),n=0;
 const copy=duplicateCanvasObjects(page,state,['table'],()=> 'table-copy-'+n++),id=copy.ids[0];
 state=setCanvasTableTrack(page,copy.state,'table','columnWidths',0,140);
 let index=canvasIndex(editCanvas(page,state));assert.deepEqual(index.get(id)!.widget.table,{rowHeights:[30,50],columnWidths:[100,120]});
 state=deleteCanvasObjects(page,state,['table']);assert.equal(state.tables?.length??0,0);
 index=canvasIndex(editCanvas(page,state));assert.equal(index.has('cell-edge'),false);assert.equal(index.get(id)!.widget.width,220);
 const nested=setCanvasTableTrack(page,{moves:[],texts:[]},'nested-table','rowHeights',0,40);
 const deleted=deleteCanvasObjects(page,nested,['group']);assert.equal(deleted.tables?.length??0,0);assert.doesNotThrow(()=>editCanvas(page,deleted));
});

test('locks, transformed or complex cells and missing connector geometry reject edits atomically',()=>{
 const page=canvasTableTracksCase(),empty={moves:[],texts:[]};
 for(const [lock,id] of [['table','table'],['cell-3','table'],['group','nested-table']]){
  const state=setLayerFlag(page,empty,[lock],'locked',true),before=structuredClone(state);
  assert.throws(()=>setCanvasTableTrack(page,state,id,'rowHeights',0,40),/Unlock/);assert.deepEqual(state,before);
 }
 for(const mutate of [
  (p:typeof page)=>{p.widgets[0].css.transform='rotate(10deg)';},
  (p:typeof page)=>{p.widgets[0].children![0].css.transform='rotate(10deg)';},
  (p:typeof page)=>{p.widgets[0].children![0].states=[];},
  (p:typeof page)=>{p.widgets[0].children![0].kind='unsupported';},
  (p:typeof page)=>{p.widgets[0].children![0].content.push({kind:'image',asset:null,alt:'image'});},
 ]){
  const changed=structuredClone(page);mutate(changed);const before=structuredClone(changed);
  assert.equal(canvasTableEditable('table',canvasIndex(changed)),false);
  assert.throws(()=>setCanvasTableTrack(changed,empty,'table','rowHeights',0,40),/read-only/);assert.deepEqual(changed,before);
 }
 const legacy=structuredClone(page);delete canvasIndex(legacy).get('cell-edge')!.widget.connection!.geometry;
 assert.throws(()=>setCanvasTableTrack(legacy,empty,'table','columnWidths',0,100),/Regenerate/);
});

test('version 8 saves locked table tracks alongside prior styles and reads literal version 7 data',()=>{
 const page=canvasTableTracksCase();let state=setCanvasTableTrack(page,{moves:[],texts:[],paragraphStyles:[{id:'cell-0',content:0,paragraph:0,align:'right'}]},'table','rowHeights',0,40);
 state=setLayerFlag(page,state,['table'],'locked',true);
 const saved=saveCanvasState(page,'sha',state);assert.equal(saved.schema,'axurecraft-canvas@11');
 assert.deepEqual(saved.tables,[{id:'table',rowHeights:[40,50],columnWidths:[80,120]}]);
 const restored=restoreCanvasState(JSON.stringify(saved),page,'sha');assert.deepEqual(restored,state);
 assert.equal(canvasIndex(editCanvas(page,restored)).get('table')!.widget.height,90);
 assert.deepEqual(saveCanvasState(page,'sha',restored),saved);
 const old={schema:'axurecraft-canvas@7',sourceSha256:'sha',pageId:page.id,baseline:JSON.stringify(page),moves:[],texts:[],sizes:[],paragraphStyles:[{id:'cell-0',content:0,paragraph:0,align:'right'}]};
 assert.deepEqual(restoreCanvasState(JSON.stringify(old),page,'sha'),{moves:[],texts:[],paragraphStyles:[{id:'cell-0',content:0,paragraph:0,align:'right'}]});
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),page,'changed'),/conflict/);
});

test('invalid track values, counts and duplicate or missing targets fail without changing the document',()=>{
 const page=canvasTableTracksCase(),before=structuredClone(page),state=setCanvasTableTrack(page,{moves:[],texts:[]},'table','rowHeights',0,40),snapshot=structuredClone(state);
 for(const [axis,track,value] of [['rowHeights',-1,40],['columnWidths',2,40],['rowHeights',.5,40],['other',0,40],['rowHeights',0,0],['rowHeights',0,NaN],['rowHeights',0,Infinity],['rowHeights',0,'40']]){
  assert.throws(()=>setCanvasTableTrack(page,state,'table',axis as TableAxis,track as number,value as number));
 }
 const saved=saveCanvasState(page,'sha',state),record={id:'table',rowHeights:[40,50],columnWidths:[80,120]};
 for(const tables of [null,{},[null],[{}],[{...record,id:'missing'}],[{...record,id:'cell-0'}],[{...record,rowHeights:[40]}],[{...record,columnWidths:[80,120,40]}],[{...record,rowHeights:[0,50]}],[{...record,rowHeights:[null,50]}],[{...record,rowHeights:[Number.MAX_VALUE,Number.MAX_VALUE]}],[record,record]]){
  assert.throws(()=>restoreCanvasState(JSON.stringify({...saved,tables}),page,'sha'));
 }
 assert.deepEqual(state,snapshot);assert.deepEqual(page,before);
});
