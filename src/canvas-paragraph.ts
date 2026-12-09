import type {Page,RichText} from './model.ts';
import {canvasIndex,canvasTextEditable,editCanvas,type CanvasEntry,type CanvasState} from './flow-canvas-model.ts';
import {assertLayerEditable} from './canvas-layers.ts';

export type ParagraphAlignment='left'|'center'|'right'|'justify';
export interface ParagraphTarget {id:string;content:number;paragraph:number}
export interface CanvasParagraphStyle extends ParagraphTarget {align:ParagraphAlignment}
export const sameParagraph=(a:ParagraphTarget,b:ParagraphTarget):boolean=>a.id===b.id&&a.content===b.content&&a.paragraph===b.paragraph;
function targetParagraph(target:ParagraphTarget,index:Map<string,CanvasEntry>):RichText['paragraphs'][number] {
 if(!target||typeof target.id!=='string'||![target.content,target.paragraph].every(n=>Number.isSafeInteger(n)&&n>=0)||!canvasTextEditable(target.id,index))throw new Error('Invalid canvas paragraph target');
 const c=index.get(target.id)!.widget.content[target.content];
 const paragraph=c?.kind==='text'?c.paragraphs[target.paragraph]:undefined;
 if(!paragraph)throw new Error('Invalid canvas paragraph target');
 return paragraph;
}
/** Replaying saved edits must work when their objects were locked after editing. */
export function applyCanvasParagraphStyles(styles:CanvasParagraphStyle[]|undefined,index:Map<string,CanvasEntry>):void {
 if(styles===undefined)return;
 if(!Array.isArray(styles))throw new Error('Invalid canvas paragraph styles');
 const seen=new Set<string>();
 for(const edit of styles){
  const paragraph=targetParagraph(edit,index),key=JSON.stringify([edit.id,edit.content,edit.paragraph]);
  if(seen.has(key)||!['left','center','right','justify'].includes(edit.align))throw new Error('Invalid canvas paragraph alignment');
  seen.add(key);
  delete paragraph.css.textAlign;
  paragraph.css['text-align']=edit.align;
 }
}
/** null removes only this paragraph's override, restoring its authored alignment. */
export function setCanvasParagraphAlignment(page:Page,state:CanvasState,target:ParagraphTarget,align:ParagraphAlignment|null):CanvasState {
 const index=canvasIndex(editCanvas(page,state));targetParagraph(target,index);assertLayerEditable([target.id],state.layers,index);
 const record={id:target.id,content:target.content,paragraph:target.paragraph,align:align!};
 const existing=state.paragraphStyles?.some(e=>sameParagraph(e,target));
 const paragraphStyles=(state.paragraphStyles??[]).flatMap(e=>sameParagraph(e,target)?align===null?[]:[record]:[e]);
 if(!existing&&align!==null)paragraphStyles.push(record);
 const {paragraphStyles:_previous,...rest}=state;
 const next={...rest,...(paragraphStyles.length?{paragraphStyles}:{})};editCanvas(page,next);return next;
}
