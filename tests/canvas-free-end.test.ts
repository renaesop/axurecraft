import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasFreeEndCases} from './fixtures/canvas-free-end.ts';
import {canvasFreeEndEditable,setCanvasFreeEnd} from '../src/canvas-free-end.ts';
import {canvasIndex,editCanvas,resizeCanvasState,saveCanvasState,restoreCanvasState,type CanvasState} from '../src/flow-canvas-model.ts';
import {duplicateCanvasObjects,deleteCanvasObjects} from '../src/canvas-objects.ts';
import {setLayerFlag} from '../src/canvas-layer-actions.ts';
const empty:CanvasState={moves:[],texts:[]};
const widget=(page:ReturnType<typeof canvasFreeEndCases>[number],id:string)=>canvasIndex(page).get(id)!.widget;
const geometry=(page:ReturnType<typeof canvasFreeEndCases>[number],id:string)=>widget(page,id).connection!.geometry!;
const path=(page:ReturnType<typeof canvasFreeEndCases>[number],id:string)=>widget(page,id).content.find(c=>c.kind==='vector')!.paths[0].data;

test('free end edits preserve attached port, styling and source, and reset independently',()=>{
 const [page]=canvasFreeEndCases(),original=structuredClone(page),id='label-straight';
 const state=setCanvasFreeEnd(page,empty,id,'end',{x:400,y:-20}),edited=editCanvas(page,state),w=widget(edited,id);
 assert.deepEqual(state.freeEnds,[{id,end:{x:400,y:-20}}]);
 assert.deepEqual(geometry(edited,id),{space:'parent',start:{x:140,y:60},end:{x:400,y:-20},points:[],label:{x:270,y:20}});
 assert.equal(path(edited,id),'M 0 80 L 260 0');
 assert.deepEqual(w.connection!.start,{target:'a',port:'right'});assert.deepEqual(w.connection!.end,{});assert.deepEqual(w.source,widget(page,id).source);
 assert.deepEqual(w.behaviors,widget(page,id).behaviors);assert.deepEqual(w.content.find(c=>c.kind==='text')!.paragraphs,widget(page,id).content.find(c=>c.kind==='text')!.paragraphs);
 assert.deepEqual(editCanvas(page,setCanvasFreeEnd(page,state,id,'end',null)),page);assert.deepEqual(page,original);
 assert.throws(()=>setCanvasFreeEnd(page,state,id,'start',{x:5,y:5}),/target/);
 const moved=editCanvas(page,{...state,moves:[{id:'a',x:90,y:70}]});
 assert.deepEqual(geometry(moved,id).start,{x:190,y:90});assert.deepEqual(geometry(moved,id).end,{x:400,y:-20});
});
test('curve handles follow only their end, orthogonal terminal leg changes preserve interior coordinates',()=>{
 const [page]=canvasFreeEndCases();
 let state=setCanvasFreeEnd(page,empty,'label-curve','end',{x:340,y:380});
 let g=geometry(editCanvas(page,state),'label-curve');assert.deepEqual(g.controls,[{x:180,y:300},{x:300,y:440}]);assert.deepEqual(g.label,{x:240,y:370});
 state=setCanvasFreeEnd(page,state,'label-curve','start',{x:120,y:350});g=geometry(editCanvas(page,state),'label-curve');
 assert.deepEqual(g.controls,[{x:160,y:290},{x:300,y:440}]);assert.deepEqual(g.label,{x:230,y:365});
 state=setCanvasFreeEnd(page,state,'label-curve','start',null);assert.deepEqual(geometry(editCanvas(page,state),'label-curve').end,{x:340,y:380});
 const translated=editCanvas(page,{...empty,freeEnds:[{id:'label-curve',start:{x:150,y:350},end:{x:310,y:350}}],connectorLabels:[{id:'label-curve',x:5,y:-7}]});
 assert.deepEqual(geometry(translated,'label-curve').controls,[{x:190,y:290},{x:270,y:410}]);assert.deepEqual(geometry(translated,'label-curve').label,{x:235,y:343});assert.equal(path(translated,'label-curve'),'M 0 60 C 40 0 120 120 160 60');
 const elbow=editCanvas(page,setCanvasFreeEnd(page,empty,'label-elbow','end',{x:400,y:300}));
 assert.deepEqual(geometry(elbow,'label-elbow').points,[{x:220,y:160},{x:220,y:300}]);assert.equal(path(elbow,'label-elbow'),'M 0 0 L 80 0 L 80 140 L 260 140');
 // Extra interior bend stays literal even with asymmetric end movement.
 const edge=widget(page,'label-elbow');edge.connection!.geometry!.points=[{x:220,y:160},{x:220,y:200},{x:250,y:200},{x:250,y:260}];
 const bends=geometry(editCanvas(page,setCanvasFreeEnd(page,empty,edge.id,'end',{x:400,y:300})),edge.id).points;
 assert.deepEqual(bends,[{x:220,y:160},{x:220,y:200},{x:250,y:200},{x:250,y:300}]);
});
test('parent movement and nonuniform resize compose once; commands after resizing store baseline coordinates',()=>{
 const [page]=canvasFreeEndCases();let state=setCanvasFreeEnd(page,empty,'label-inner','end',{x:250,y:30});
 state={...state,moves:[{id:'label-group',x:700,y:150}]};
 assert.deepEqual(geometry(editCanvas(page,state),'label-inner').end,{x:250,y:30});
 state=resizeCanvasState(page,state,{id:'label-group',width:600,height:300});
 assert.deepEqual(geometry(editCanvas(page,state),'label-inner').start,{x:200,y:60});assert.deepEqual(geometry(editCanvas(page,state),'label-inner').end,{x:500,y:90});
 state=setCanvasFreeEnd(page,state,'label-inner','end',{x:550,y:120});assert.deepEqual(state.freeEnds,[{id:'label-inner',end:{x:275,y:40}}]);
 assert.deepEqual(geometry(editCanvas(page,state),'label-inner').end,{x:550,y:120});
 assert.deepEqual(geometry(editCanvas(page,setCanvasFreeEnd(page,state,'label-inner','end',null)),'label-inner').end,{x:400,y:60});
});
test('group copies bake free geometry independently, retained edits survive movement and deletion cleans references',()=>{
 const [page]=canvasFreeEndCases();const state=setCanvasFreeEnd(page,empty,'label-inner','end',{x:250,y:30});
 let n=0;const copied=duplicateCanvasObjects(page,state,['label-group'],()=> 'free-copy-'+n++);
 const copy=copied.state.objects!.added[0].widget,edge=copy.children!.find(w=>w.connection)!,node=copy.children!.find(w=>w.source.guid==='ga')!;
 assert.deepEqual(geometry(editCanvas(page,copied.state),edge.id).end,{x:250,y:30});
 assert.deepEqual(copied.state.freeEnds,[{id:'label-inner',end:{x:250,y:30}}]);
 const moved={...copied.state,moves:[...copied.state.moves,{id:node.id,x:50,y:0}]};
 assert.deepEqual(geometry(editCanvas(page,moved),edge.id).start,{x:150,y:20});assert.deepEqual(geometry(editCanvas(page,moved),edge.id).end,{x:250,y:30});
 const deleted=deleteCanvasObjects(page,moved,['label-group']);assert.deepEqual(deleted.freeEnds,[]);assert.deepEqual(geometry(editCanvas(page,deleted),edge.id).end,{x:250,y:30});
});
test('free endpoint validation rejects malformed, attached, unsupported, locked and overflow edits atomically',()=>{
 const [page]=canvasFreeEndCases(),original=structuredClone(page);
 const state=setCanvasFreeEnd(page,empty,'label-straight','end',{x:0,y:-12.5}),snapshot=structuredClone(state);
 for(const freeEnds of [null,{},[{id:'missing',end:{x:1,y:2}}],[{id:'label-straight'}],[{id:'label-straight',start:{x:1,y:2}}],[{id:'label-straight',end:null}],[{id:'label-straight',end:{x:'2',y:0}}],[{id:'label-straight',end:{x:NaN,y:0}}],[{id:'label-straight',end:{x:0,y:0}},{id:'label-straight',end:{x:0,y:0}}]])assert.throws(()=>editCanvas(page,{...state,freeEnds} as CanvasState));
 for(const id of ['label-legacy','label-dynamic'])assert.equal(canvasFreeEndEditable(id,'end',canvasIndex(page)),false);
 const locked=setLayerFlag(page,state,['label-straight'],'locked',true);assert.throws(()=>setCanvasFreeEnd(page,locked,'label-straight','end',null),/lock/i);assert.deepEqual(geometry(editCanvas(page,locked),'label-straight').end,{x:0,y:-12.5});
 const groupState=setLayerFlag(page,empty,['label-group'],'locked',true);assert.throws(()=>setCanvasFreeEnd(page,groupState,'label-inner','end',{x:1,y:2}),/lock/i);
 const rotated=structuredClone(page);widget(rotated,'label-group').css.transform='rotate(10deg)';assert.equal(canvasFreeEndEditable('label-inner','end',canvasIndex(rotated)),false);
 const badPath=structuredClone(page);widget(badPath,'label-curve').content.find(c=>c.kind==='vector')!.paths.push({data:'M 0 0 L 1 1',fill:'none',fillOpacity:1,strokeWidth:1});assert.equal(canvasFreeEndEditable('label-curve','end',canvasIndex(badPath)),false);
 const overflow={moves:[],texts:[],freeEnds:[{id:'label-curve',start:{x:-Number.MAX_VALUE,y:0},end:{x:Number.MAX_VALUE,y:0}}]};assert.throws(()=>editCanvas(page,overflow),/overflow/);
 const textOverflow=structuredClone(page);widget(textOverflow,'label-curve').content.find(c=>c.kind==='text')!.css.left=Number.MAX_VALUE+'px';
 assert.throws(()=>editCanvas(textOverflow,{...empty,freeEnds:[{id:'label-curve',start:{x:140,y:360},end:{x:1e308,y:360}}]}),/overflow/);
 assert.deepEqual(page,original);assert.deepEqual(state,snapshot);
});
test('@11 save/reopen preserves free ends and rejects invalid files; literal @10 stays compatible',()=>{
 const [page]=canvasFreeEndCases();const state=setCanvasFreeEnd(page,empty,'label-straight','end',{x:0,y:-12.5});
 const saved=saveCanvasState(page,'sha',state);assert.equal(saved.schema,'axurecraft-canvas@11');assert.deepEqual(saved.freeEnds,[{id:'label-straight',end:{x:0,y:-12.5}}]);
 assert.deepEqual(restoreCanvasState(JSON.stringify(saved),page,'sha'),state);
 const old={schema:'axurecraft-canvas@10',sourceSha256:'sha',pageId:page.id,baseline:JSON.stringify(page),moves:[],texts:[],sizes:[],connectorLabels:[{id:'label-straight',x:20,y:-10}]};
 assert.deepEqual(geometry(editCanvas(page,restoreCanvasState(JSON.stringify(old),page,'sha')),'label-straight').label,{x:240,y:50});
 assert.throws(()=>restoreCanvasState(JSON.stringify({...saved,freeEnds:[{id:'label-straight',start:{x:1,y:0}}]}),page,'sha'),/target/);
 assert.throws(()=>restoreCanvasState(JSON.stringify(saved),page,'other'),/conflict/);
 assert.deepEqual(geometry(editCanvas(page,state),'label-straight').end,{x:0,y:-12.5});
});

test('native RP/RPTEAM free endpoints retain marker and label appearance through conversion and editing',async()=>{
 const {convertRp9}=await import('../src/convert.ts');const {connectorLabelsFile}=await import('./fixtures/connector-labels.ts');
 for(const team of [false,true]){
  const {project}=convertRp9(connectorLabelsFile(team,{only:'horizontal'})),page=project.pages[0],original=structuredClone(page),w=page.widgets[0];
  assert.equal(canvasFreeEndEditable(w.id,'end',canvasIndex(page)),true);
  const result=editCanvas(page,setCanvasFreeEnd(page,empty,w.id,'end',{x:260,y:180})),after=result.widgets[0];
  assert.deepEqual(after.connection!.start,{});assert.deepEqual(after.connection!.end,{});
  assert.deepEqual(geometry(result,w.id),{space:'parent',start:{x:60,y:160},end:{x:260,y:180},points:[],label:{x:160,y:170}});
  assert.equal(path(result,w.id),'M 0 0 L 200 20');
  const a=after.content.find(c=>c.kind==='vector')!,b=w.content.find(c=>c.kind==='vector')!;
  assert.deepEqual(a.markers,b.markers);assert.equal(a.paths[0].stroke,b.paths[0].stroke);assert.equal(a.paths[0].strokeWidth,b.paths[0].strokeWidth);
  assert.deepEqual(after.content.find(c=>c.kind==='text')!.paragraphs,w.content.find(c=>c.kind==='text')!.paragraphs);assert.deepEqual(after.source,w.source);assert.deepEqual(page,original);
  const roundedPage=convertRp9(connectorLabelsFile(team,{only:'rounded'})).project.pages[0],rounded=roundedPage.widgets[0];
  const changed=editCanvas(roundedPage,setCanvasFreeEnd(roundedPage,empty,rounded.id,'end',{x:300,y:500}));
  assert.deepEqual(geometry(changed,rounded.id).points,[{x:300,y:400}]);assert.deepEqual(geometry(changed,rounded.id).label,{x:230,y:400});
  assert.equal(path(changed,rounded.id),'M 0 0 L 235 0 A 5 5 0 0 1 240 5 L 240 100');
 }
});
