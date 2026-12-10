import type {Page,CanvasPoint,RichText} from './model.ts';
import {canvasIndex,canvasTextEditable,editCanvas,type CanvasEntry,type CanvasState} from './flow-canvas-model.ts';
import {assertLayerEditable} from './canvas-layers.ts';
export interface CanvasConnectorLabel extends CanvasPoint {id:string}
const px=(value:string|undefined):number=>typeof value==='string'&&/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?px$/i.test(value)?Number(value.slice(0,-2)):NaN;
export function canvasConnectorLabelEditable(id:string,index:Map<string,CanvasEntry>):boolean {
 let entry=index.get(id);const w=entry?.widget,g=w?.connection?.geometry;
 if(!w||!g?.label||g.space!=='parent'||![g.label.x,g.label.y].every(Number.isFinite)||!canvasTextEditable(id,index)||w.children?.length)return false;
 while(entry){if(entry.widget.css.transform||entry.widget.panel||entry.widget.tree||entry.widget.menu)return false;const parent=entry.parent;entry=parent?index.get(parent):undefined;if(entry&&entry.widget.kind!=='group')return false;}
 const texts=w.content.filter((c):c is RichText=>c.kind==='text');
 return texts.length>0&&texts.every(c=>!c.css.transform&&(!c.css.position||c.css.position==='absolute')&&c.css.right==='auto'&&c.css.bottom==='auto'&&[px(c.css.left),px(c.css.top),px(c.css.width),px(c.css.height)].every(Number.isFinite)&&px(c.css.width)>0&&px(c.css.height)>0);
}
/** Applied after native endpoint reattachment. Offsets are fixed parent-space pixels. */
export function applyCanvasConnectorLabels(edits:CanvasConnectorLabel[]|undefined,index:Map<string,CanvasEntry>):void {
 if(edits===undefined)return;
 if(!Array.isArray(edits))throw new Error('Invalid connector labels');
 const seen=new Set<string>();
 for(const edit of edits){
  if(!edit||typeof edit.id!=='string'||seen.has(edit.id)||!canvasConnectorLabelEditable(edit.id,index))throw new Error('Invalid connector label target');
  if(![edit.x,edit.y].every(n=>typeof n==='number'&&Number.isFinite(n)))throw new Error('Invalid connector label offset');
  seen.add(edit.id);const w=index.get(edit.id)!.widget,g=w.connection!.geometry!,label={x:g.label!.x+edit.x,y:g.label!.y+edit.y};
  if(![label.x,label.y].every(Number.isFinite))throw new Error('Connector label overflow');
  for(const c of w.content)if(c.kind==='text'){
   const left=px(c.css.left)+edit.x,top=px(c.css.top)+edit.y;
   if(![left,top].every(Number.isFinite))throw new Error('Connector label overflow');
   c.css.left=left+'px';c.css.top=top+'px';
  }
  g.label=label;
 }
}
/** null (or two zeroes) restores the native moving label without touching text or routing. */
export function setCanvasConnectorLabel(page:Page,state:CanvasState,id:string,offset:CanvasPoint|null):CanvasState {
 const index=canvasIndex(editCanvas(page,state));
 if(!canvasConnectorLabelEditable(id,index))throw new Error('Invalid connector label target');
 assertLayerEditable([id],state.layers,index);
 if(offset!==null&&(!offset||![offset.x,offset.y].every(n=>typeof n==='number'&&Number.isFinite(n))))throw new Error('Invalid connector label offset');
 const record=offset&& (offset.x!==0||offset.y!==0)?{id,x:offset.x,y:offset.y}:null;
 const existing=state.connectorLabels?.some(e=>e.id===id);
 const connectorLabels=(state.connectorLabels??[]).flatMap(e=>e.id===id?record?[record]:[]:[e]);
 if(!existing&&record)connectorLabels.push(record);
 const {connectorLabels:_previous,...rest}=state;
 const next={...rest,...(connectorLabels.length?{connectorLabels}:{})};editCanvas(page,next);return next;
}
