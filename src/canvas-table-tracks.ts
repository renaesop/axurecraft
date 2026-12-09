import type {Page} from './model.ts';
import {layoutTable} from './table.ts';
import {canvasIndex,canvasMovable,canvasReadOnly,editCanvas,type CanvasEntry,type CanvasState} from './flow-canvas-model.ts';
import {assertLayerEditable} from './canvas-layers.ts';

export interface CanvasTableTracks {id:string;rowHeights:number[];columnWidths:number[]}
export type TableAxis='rowHeights'|'columnWidths';
const validTracks=(tracks:unknown):tracks is number[]=>Array.isArray(tracks)&&tracks.length>0&&[...tracks].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=1)&&Number.isFinite(tracks.reduce((sum,n)=>sum+n,0));
export function canvasTableEditable(id:string,index:Map<string,CanvasEntry>):boolean {
 const w=index.get(id)?.widget;
 if(!w?.table||w.kind!=='table'||!canvasMovable(id,index)||w.css.transform||w.content.length||!validTracks(w.table.rowHeights)||!validTracks(w.table.columnWidths))return false;
 return w.children?.length===w.table.rowHeights.length*w.table.columnWidths.length&&w.children.every(c=>c.type==='TableCell'&&c.kind==='shape'&&!canvasReadOnly(c)&&!c.css.transform&&!c.children?.length&&!c.panel&&!c.table&&!c.tree&&!c.menu&&c.content.every(t=>t.kind==='text'));
}
function validate(tables:CanvasTableTracks[]|undefined,index:Map<string,CanvasEntry>):void {
 if(tables===undefined)return;
 if(!Array.isArray(tables))throw new Error('Invalid canvas table tracks');
 const seen=new Set<string>();
 for(const edit of tables){
  if(!edit||typeof edit.id!=='string'||seen.has(edit.id)||!canvasTableEditable(edit.id,index))throw new Error('Invalid or read-only canvas table');
  seen.add(edit.id);const table=index.get(edit.id)!.widget.table!;
  if(!validTracks(edit.rowHeights)||!validTracks(edit.columnWidths)||edit.rowHeights.length!==table.rowHeights.length||edit.columnWidths.length!==table.columnWidths.length)throw new Error('Invalid canvas table tracks');
 }
}
/** Renderers use tracks even if stored cell bounds are stale. Use the same original bounds for attachments. */
export function canvasTableBaseline(page:Page,tables:CanvasTableTracks[]|undefined):Page {
 if(tables===undefined)return page;validate(tables,canvasIndex(page));if(!tables.length)return page;
 const result=structuredClone(page),index=canvasIndex(result);
 for(const {id} of tables){const widget=index.get(id)!.widget;Object.assign(widget,layoutTable(widget));}
 return result;
}
/** Called before connector reattachment. Replaying edits is allowed after subsequent locking. */
export function applyCanvasTableTracks(tables:CanvasTableTracks[]|undefined,index:Map<string,CanvasEntry>):void {
 for(const edit of tables??[]){
  const widget=index.get(edit.id)!.widget;
  widget.table={rowHeights:[...edit.rowHeights],columnWidths:[...edit.columnWidths]};Object.assign(widget,layoutTable(widget));
 }
}
export function setCanvasTableTrack(page:Page,state:CanvasState,id:string,axis:TableAxis,track:number,value:number):CanvasState {
 const index=canvasIndex(editCanvas(page,state));
 if(!canvasTableEditable(id,index))throw new Error('Invalid or read-only canvas table');
 assertLayerEditable([id],state.layers,index);
 const table=index.get(id)!.widget.table!;
 if(!['rowHeights','columnWidths'].includes(axis)||!Number.isSafeInteger(track)||track<0||track>=table[axis].length||!Number.isFinite(value)||value<1)throw new Error('Invalid canvas table track');
 const edit={id,rowHeights:[...table.rowHeights],columnWidths:[...table.columnWidths]};edit[axis][track]=value;
 const tables=(state.tables??[]).map(e=>e.id===id?edit:e);if(!tables.some(e=>e.id===id))tables.push(edit);
 const next={...state,tables};editCanvas(page,next);return next;
}
export function resetCanvasTableTracks(page:Page,state:CanvasState,id:string):CanvasState {
 const index=canvasIndex(editCanvas(page,state));if(!canvasTableEditable(id,index))throw new Error('Invalid or read-only canvas table');
 assertLayerEditable([id],state.layers,index);
 const {tables:_previous,...rest}=state,tables=(state.tables??[]).filter(e=>e.id!==id);
 const next={...rest,...(tables.length?{tables}:{})};editCanvas(page,next);return next;
}
