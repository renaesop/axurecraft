import {convertRp9} from '../src/convert.ts';
import {connectorLabelsFile} from './fixtures/connector-labels.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasConnectorLabelCases} from './fixtures/canvas-connector-label.ts';
import {canvasConnectorLabelEditable,setCanvasConnectorLabel} from '../src/canvas-connector-label.ts';
import {canvasIndex,editCanvas,resizeCanvasState,saveCanvasState,restoreCanvasState,type CanvasState} from '../src/flow-canvas-model.ts';
import {translateSelection} from '../src/canvas-selection.ts';
import {duplicateCanvasObjects,deleteCanvasObjects} from '../src/canvas-objects.ts';
import {setLayerFlag} from '../src/canvas-layer-actions.ts';
const empty:CanvasState={moves:[],texts:[]};
const widget=(page:ReturnType<typeof canvasConnectorLabelCases>[number],id:string)=>canvasIndex(page).get(id)!.widget;
const label=(page:ReturnType<typeof canvasConnectorLabelCases>[number],id:string)=>widget(page,id).connection!.geometry!.label;

test('label offsets change only native label coordinates and fixed text-panel positions',()=>{
 const [page]=canvasConnectorLabelCases(),before=structuredClone(page);
 for(const [id,x,y,left,top,lx,ly] of [['label-straight',20,-15,'50px','-25px',240,45],['label-elbow',-10,25,'20px','65px',210,235],['label-curve',12.5,-7,'42.5px','43px',232.5,353]] as const){
  const state=setCanvasConnectorLabel(page,empty,id,{x,y}),expected=structuredClone(page),w=widget(expected,id);
  w.connection!.geometry!.label={x:lx,y:ly};const text=w.content.find(c=>c.kind==='text')!;text.css.left=left;text.css.top=top;
  assert.deepEqual(editCanvas(page,state),expected);
  assert.deepEqual(state,{moves:[],texts:[],connectorLabels:[{id,x,y}]});
  assert.deepEqual(setCanvasConnectorLabel(page,state,id,null),empty);
  assert.deepEqual(setCanvasConnectorLabel(page,state,id,{x:0,y:0}),empty);
 }
 assert.deepEqual(page,before);
});

test('offsets follow endpoint reattachment and group movement without changing routing or scaling the offset',()=>{
 const [page]=canvasConnectorLabelCases(),state=setCanvasConnectorLabel(page,empty,'label-straight',{x:20,y:-15});
 const moved=translateSelection(page,state,['b'],100,0),result=editCanvas(page,moved);
 assert.deepEqual(label(result,'label-straight'),{x:290,y:45});
 const w=widget(result,'label-straight');assert.deepEqual(w.connection!.geometry!.start,{x:140,y:60});assert.deepEqual(w.connection!.geometry!.end,{x:400,y:60});assert.deepEqual(w.connection!.geometry!.points,[]);
 assert.equal(w.content.find(c=>c.kind==='text')!.css.left,'100px');assert.equal(w.content.find(c=>c.kind==='text')!.css.top,'-25px');
 const resized=resizeCanvasState(page,state,{id:'a',width:200,height:40});assert.deepEqual(label(editCanvas(page,resized),'label-straight'),{x:290,y:45});
 const inner=setCanvasConnectorLabel(page,empty,'label-inner',{x:10,y:-5});
 const shifted=editCanvas(page,translateSelection(page,inner,['label-group'],50,50));
 assert.deepEqual(label(shifted,'label-inner'),{x:160,y:15});assert.deepEqual(canvasIndex(shifted).get('label-inner')!.origin,{x:650,y:150});
 const doubled=editCanvas(page,resizeCanvasState(page,inner,{id:'label-group',width:600,height:200}));
 assert.deepEqual(label(doubled,'label-inner'),{x:310,y:35});
 assert.deepEqual(widget(doubled,'label-inner').connection!.geometry!.start,{x:200,y:40});assert.deepEqual(widget(doubled,'label-inner').connection!.geometry!.end,{x:400,y:40});
 const free=setCanvasConnectorLabel(page,empty,'label-curve',{x:5,y:10});
 const unrelated=editCanvas(page,translateSelection(page,free,['a'],20,0));assert.deepEqual(label(unrelated,'label-curve'),{x:225,y:370});
 assert.deepEqual(widget(unrelated,'label-curve').connection!.geometry!.controls,[{x:180,y:300},{x:260,y:420}]);
});

test('label copy records remap independently and survive later node movement; deletion removes stale references',()=>{
 const [page]=canvasConnectorLabelCases();let n=0;
 const state=setCanvasConnectorLabel(page,empty,'label-inner',{x:10,y:-5}),copy=duplicateCanvasObjects(page,state,['label-group'],()=> 'label-copy-'+n++);
 const group=widget(editCanvas(page,copy.state),copy.ids[0]),edge=group.children!.find(w=>w.connection)!,end=group.children!.find(w=>w.source.guid==='gb')!;
 assert.deepEqual(copy.state.connectorLabels,[{id:'label-inner',x:10,y:-5},{id:edge.id,x:10,y:-5}]);
 assert.deepEqual(edge.source,widget(page,'label-inner').source);
 assert.deepEqual(edge.connection!.geometry!.label,{x:160,y:15});
 const changed=setCanvasConnectorLabel(page,copy.state,'label-inner',{x:30,y:10});
 const moved=translateSelection(page,changed,[end.id],50,0),result=editCanvas(page,moved);
 assert.deepEqual(label(result,edge.id),{x:185,y:15});assert.deepEqual(label(result,'label-inner'),{x:180,y:30});
 const deleted=deleteCanvasObjects(page,moved,['label-group']);assert.deepEqual(deleted.connectorLabels,[{id:edge.id,x:10,y:-5}]);assert.doesNotThrow(()=>editCanvas(page,deleted));
 const straight=setCanvasConnectorLabel(page,empty,'label-straight',{x:10,y:0});assert.deepEqual(deleteCanvasObjects(page,straight,['a']).connectorLabels,[]);
});

test('label editing preserves text styles and locks, while unsupported layouts remain read-only',()=>{
 const [page]=canvasConnectorLabelCases();
 const initial:CanvasState={moves:[],texts:[{id:'label-straight',content:1,paragraph:0,run:0,text:'changed'}],textStyles:[{id:'label-straight',content:1,paragraph:0,run:0,css:{color:'#aabbcc'}}],paragraphStyles:[{id:'label-straight',content:1,paragraph:0,align:'right'}],opacities:[{id:'label-straight',opacity:.5}]},before=structuredClone(initial);
 const state=setCanvasConnectorLabel(page,initial,'label-straight',{x:4,y:5});assert.deepEqual(setCanvasConnectorLabel(page,state,'label-straight',null),initial);
 const locked=setLayerFlag(page,state,['label-straight'],'locked',true);assert.deepEqual(label(editCanvas(page,locked),'label-straight'),{x:224,y:65});
 for(const [lock,id] of [['label-straight','label-straight'],['label-group','label-inner']])assert.throws(()=>setCanvasConnectorLabel(page,setLayerFlag(page,empty,[lock],'locked',true),id,{x:1,y:0}),/Unlock/);
 for(const id of ['a','label-group','label-legacy','label-empty','label-dynamic','missing']){assert.equal(canvasConnectorLabelEditable(id,canvasIndex(page)),false);assert.throws(()=>setCanvasConnectorLabel(page,empty,id,{x:1,y:2}),/label target/);}
 for(const css of [{left:'20%'},{width:'auto'},{transform:'rotate(10deg)'},{right:'0px'}]){const altered=structuredClone(page);Object.assign(widget(altered,'label-straight').content.find(c=>c.kind==='text')!.css,css);assert.throws(()=>setCanvasConnectorLabel(altered,empty,'label-straight',{x:1,y:2}),/label target/);}
 const rotated=structuredClone(page);widget(rotated,'label-group').css.transform='rotate(20deg)';assert.equal(canvasConnectorLabelEditable('label-inner',canvasIndex(rotated)),false);
 assert.deepEqual(initial,before);
});

test('current documents save literal label offsets and read version 9 opacity',()=>{
 const [page]=canvasConnectorLabelCases();let state=setCanvasConnectorLabel(page,empty,'label-straight',{x:-12.5,y:24});state=setLayerFlag(page,state,['label-straight'],'locked',true);
 const saved=saveCanvasState(page,'sha',state);assert.equal(saved.schema,'axurecraft-canvas@10');assert.deepEqual(saved.connectorLabels,[{id:'label-straight',x:-12.5,y:24}]);
 const restored=restoreCanvasState(JSON.stringify(saved),page,'sha');assert.deepEqual(restored,state);assert.deepEqual(saveCanvasState(page,'sha',restored),saved);
 const previous={schema:'axurecraft-canvas@9',sourceSha256:'sha',pageId:'connector-labels',baseline:JSON.stringify(page),moves:[],texts:[],sizes:[],opacities:[{id:'label-straight',opacity:.5}]};
 assert.deepEqual(restoreCanvasState(JSON.stringify(previous),page,'sha'),{moves:[],texts:[],opacities:[{id:'label-straight',opacity:.5}]});
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),page,'different'),/conflict/);
 const changed=structuredClone(page);changed.widgets[0].x++;assert.throws(()=>restoreCanvasState(JSON.stringify(saved),changed,'sha'),/conflict/);
});

test('malformed offsets and late overflow fail without changing source or current state',()=>{
 const [page]=canvasConnectorLabelCases(),before=structuredClone(page),state=setCanvasConnectorLabel(page,empty,'label-straight',{x:1,y:2}),snapshot=structuredClone(state);
 for(const offset of [{x:NaN,y:0},{x:0,y:Infinity},{x:'1',y:0},{},undefined])assert.throws(()=>setCanvasConnectorLabel(page,state,'label-straight',offset as {x:number;y:number}));
 const saved=saveCanvasState(page,'sha',state),good={id:'label-straight',x:20,y:30};
 for(const connectorLabels of [null,{},[null],[{}],[good,good],[good,{id:'missing',x:1,y:0}],[{...good,id:'label-legacy'}],[{...good,x:'20'}],[{...good,y:null}]])assert.throws(()=>restoreCanvasState(JSON.stringify({...saved,connectorLabels}),page,'sha'));
 const huge=structuredClone(page);widget(huge,'label-straight').connection!.geometry!.label!.x=Number.MAX_VALUE;
 assert.throws(()=>setCanvasConnectorLabel(huge,empty,'label-straight',{x:Number.MAX_VALUE,y:0}),/overflow/);
 assert.deepEqual(state,snapshot);assert.deepEqual(page,before);
});


test('original native RP and RPTEAM label panels accept offsets without touching vector content',()=>{
 for(const team of [false,true]){
  const {project}=convertRp9(connectorLabelsFile(team,{only:'elbow'})),page=project.pages[0],w=page.widgets[0];
  assert.equal(canvasConnectorLabelEditable(w.id,canvasIndex(page)),true);
  const next=editCanvas(page,setCanvasConnectorLabel(page,empty,w.id,{x:20,y:-30})),result=next.widgets[0];
  assert.deepEqual(result.connection!.geometry!.label,{x:220,y:230});
  const text=result.content.find(c=>c.kind==='text')!;assert.equal(text.css.left,'110px');assert.equal(text.css.top,'-40px');
  assert.deepEqual(result.content.find(c=>c.kind==='vector'),w.content.find(c=>c.kind==='vector'));
  assert.deepEqual(result.source,w.source);assert.deepEqual(text.paragraphs,w.content.find(c=>c.kind==='text')!.paragraphs);
 }
});
