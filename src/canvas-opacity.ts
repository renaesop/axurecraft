import type {CanvasEntry,CanvasState} from './flow-canvas-model.ts';
import {canvasIndex,canvasTextEditable,editCanvas} from './flow-canvas-model.ts';
import {staticCanvasObject} from './canvas-structure.ts';
import {assertLayerEditable} from './canvas-layers.ts';
import type {Page} from './model.ts';

export interface CanvasOpacity {id:string;opacity:number}
export function canvasOpacityEditable(id:string,index:Map<string,CanvasEntry>):boolean {
 let entry=index.get(id);const w=entry?.widget;
 while(entry?.parent){entry=index.get(entry.parent);if(!entry||!['group','table'].includes(entry.widget.kind))return false;}
 // Groups are split into independent graph nodes: per-child alpha is not group compositing.
 return !!w&&['shape','image','control','table'].includes(w.kind)&&staticCanvasObject(w)&&canvasTextEditable(id,index)&&(!w.children?.length||!!w.table);
}
/** Replay is allowed after locking; interactive commands enforce locks separately. */
export function applyCanvasOpacities(edits:CanvasOpacity[]|undefined,index:Map<string,CanvasEntry>):void {
 if(edits===undefined)return;
 if(!Array.isArray(edits))throw new Error('Invalid canvas opacities');
 const seen=new Set<string>();
 for(const edit of edits){
  if(!edit||typeof edit.id!=='string'||seen.has(edit.id)||!canvasOpacityEditable(edit.id,index))throw new Error('Invalid canvas opacity target');
  if(typeof edit.opacity!=='number'||!Number.isFinite(edit.opacity)||edit.opacity<0||edit.opacity>1)throw new Error('Invalid canvas opacity: expected 0 to 1');
  seen.add(edit.id);index.get(edit.id)!.widget.css.opacity=String(edit.opacity);
 }
}
/** null reveals the authored opacity (including absence); no other CSS is changed. */
export function setCanvasOpacity(page:Page,state:CanvasState,id:string,opacity:number|null):CanvasState {
 const index=canvasIndex(editCanvas(page,state));
 if(!canvasOpacityEditable(id,index))throw new Error('Invalid canvas opacity target');
 assertLayerEditable([id],state.layers,index);
 const record={id,opacity:opacity!},existing=state.opacities?.some(e=>e.id===id);
 const opacities=(state.opacities??[]).flatMap(e=>e.id===id?opacity===null?[]:[record]:[e]);
 if(!existing&&opacity!==null)opacities.push(record);
 const {opacities:_previous,...rest}=state;
 const next={...rest,...(opacities.length?{opacities}:{})};editCanvas(page,next);return next;
}
