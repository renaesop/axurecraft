import type {Page,CanvasPoint} from './model.ts';
import {canvasIndex,editCanvas,type CanvasEntry,type CanvasState} from './flow-canvas-model.ts';
import {canvasBase,staticCanvasObject} from './canvas-structure.ts';
import {assertLayerEditable} from './canvas-layers.ts';
export type CanvasEndSide='start'|'end';
/** Coordinates in the unscaled parent, so group resize composes with endpoint edits. */
export interface CanvasFreeEnd {id:string;start?:CanvasPoint;end?:CanvasPoint}
const point=(p:CanvasPoint|undefined):boolean=>!!p&&[p.x,p.y].every(n=>typeof n==='number'&&Number.isFinite(n));
export function canvasFreeEndEditable(id:string,side:CanvasEndSide,index:Map<string,CanvasEntry>):boolean {
 let entry=index.get(id);const w=entry?.widget,c=w?.connection,g=c?.geometry;
 if(!w||!c||!g||!['start','end'].includes(side)||c[side].target!==undefined||g.space!=='parent'||w.children?.length)return false;
 if(!point(g.start)||!point(g.end)||!Array.isArray(g.points)||!g.points.every(point)||g.label&&!point(g.label))return false;
 if(c.routing==='curve'&&(!Array.isArray(g.controls)||g.controls.length!==2||!g.controls.every(point)))return false;
 const vectors=w.content.filter(c=>c.kind==='vector');
 if(vectors.length!==1||vectors[0].paths.length!==1)return false;
 // paintConnector translates native label panels; refuse layouts it cannot faithfully move.
 for(const content of w.content){if(content.kind==='text'){
  if(!g.label||content.css.transform||content.css.right!=='auto'||content.css.bottom!=='auto'||(content.css.position&&content.css.position!=='absolute'))return false;
  if(!['left','top'].every(k=>typeof content.css[k]==='string'&&/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?px$/i.test(content.css[k])&&Number.isFinite(parseFloat(content.css[k]))))return false;
 }else if(content.kind!=='vector')return false;}
 while(entry){if(!staticCanvasObject(entry.widget)||entry.widget.css.transform)return false;entry=entry.parent?index.get(entry.parent):undefined;if(entry&&entry.widget.kind!=='group')return false;}
 return true;
}
export function canvasFreeEndMap(edits:CanvasFreeEnd[]|undefined,index:Map<string,CanvasEntry>):Map<string,CanvasFreeEnd>{
 const result=new Map<string,CanvasFreeEnd>();if(edits===undefined)return result;
 if(!Array.isArray(edits))throw new Error('Invalid free endpoints');
 for(const edit of edits){
  if(!edit||typeof edit.id!=='string'||result.has(edit.id)||(edit.start===undefined&&edit.end===undefined))throw new Error('Invalid free endpoint record');
  for(const side of ['start','end'] as const)if(edit[side]!==undefined){
   if(!canvasFreeEndEditable(edit.id,side,index))throw new Error('Invalid free endpoint target');
   if(!point(edit[side]))throw new Error('Invalid free endpoint coordinates');
  }
  result.set(edit.id,edit);
 }
 return result;
}
/** UI coordinates are in the current parent. null restores only this end. */
export function setCanvasFreeEnd(page:Page,state:CanvasState,id:string,side:CanvasEndSide,value:CanvasPoint|null):CanvasState {
 const before=canvasIndex(canvasBase(page,state.objects)),index=canvasIndex(editCanvas(page,state));
 if(!canvasFreeEndEditable(id,side,index))throw new Error('Invalid free endpoint target');
 assertLayerEditable([id],state.layers,index);
 if(value!==null&&!point(value))throw new Error('Invalid free endpoint coordinates');
 const parent=index.get(id)!.parent,a=parent?before.get(parent)!.widget:undefined,b=parent?index.get(parent)!.widget:undefined;
 const sx=a&&b?b.width/a.width:1,sy=a&&b?b.height/a.height:1;
 if(![sx,sy].every(n=>Number.isFinite(n)&&n>0))throw new Error('Invalid free endpoint parent scale');
 const edit={...(state.freeEnds?.find(e=>e.id===id)??{id})};
 if(value===null)delete edit[side];else edit[side]={x:value.x/sx,y:value.y/sy};
 const freeEnds=(state.freeEnds??[]).filter(e=>e.id!==id);
 if(edit.start!==undefined||edit.end!==undefined)freeEnds.push(edit);
 const {freeEnds:_old,...rest}=state,next={...rest,...(freeEnds.length?{freeEnds}:{})};editCanvas(page,next);return next;
}
