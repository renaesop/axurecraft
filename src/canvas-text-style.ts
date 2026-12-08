import type {Page,TextRun} from './model.ts';
import {canvasIndex,canvasTextEditable,editCanvas,type CanvasEntry,type CanvasState} from './flow-canvas-model.ts';
import {assertLayerEditable} from './canvas-layers.ts';

export const textStyleKeys=['font-family','font-size','color','font-weight','font-style','text-decoration'] as const;
export type TextStyleKey=typeof textStyleKeys[number];
export type TextStylePatch=Partial<Record<TextStyleKey,string>>;
export interface CanvasTextStyle {id:string;content:number;paragraph:number;run:number;css:TextStylePatch}
export type TextStyleTarget=Omit<CanvasTextStyle,'css'>;
export const sameTextRun=(a:TextStyleTarget,b:TextStyleTarget):boolean=>a.id===b.id&&a.content===b.content&&a.paragraph===b.paragraph&&a.run===b.run;

function targetRun(target:TextStyleTarget,index:Map<string,CanvasEntry>):TextRun {
 if(!target||typeof target.id!=='string'||![target.content,target.paragraph,target.run].every(n=>Number.isSafeInteger(n)&&n>=0)||!canvasTextEditable(target.id,index))throw new Error('Invalid canvas text style target');
 const c=index.get(target.id)!.widget.content[target.content];
 const run=c?.kind==='text'?c.paragraphs[target.paragraph]?.runs[target.run]:undefined;
 if(!run)throw new Error('Invalid canvas text style target');
 return run;
}
function validValue(key:string,value:unknown):boolean {
 if(typeof value!=='string')return false;
 switch(key){
  // A literal font list; no CSS functions, declarations, escapes or resource URLs.
  case 'font-family':return value.length<=200&&value.split(',').every(name=>{
   name=name.trim();
   return /^("[\p{L}\p{N} _-]+"|'[\p{L}\p{N} _-]+')$/u.test(name)||name.split(/\s+/).every(word=>/^-?[\p{L}_][\p{L}\p{N}_-]*$/u.test(word));
  });
  case 'font-size':return /^(?:\d+)(?:\.\d+)?px$/.test(value)&&parseFloat(value)>=1&&parseFloat(value)<=512;
  case 'color':return /^#[\da-f]{6}$/i.test(value);
  case 'font-weight':return ['normal','bold'].includes(value);
  case 'font-style':return ['normal','italic'].includes(value);
  case 'text-decoration':return ['none','underline'].includes(value);
  default:return false;
 }
}
/** Replay persisted styles even when an object was locked after editing. Commands check locks. */
export function applyCanvasTextStyles(styles:CanvasTextStyle[]|undefined,index:Map<string,CanvasEntry>):void {
 if(styles===undefined)return;
 if(!Array.isArray(styles))throw new Error('Invalid canvas text styles');
 const seen=new Set<string>();
 for(const edit of styles){
  const run=targetRun(edit,index),key=JSON.stringify([edit.id,edit.content,edit.paragraph,edit.run]);
  if(seen.has(key)||!edit.css||typeof edit.css!=='object'||Array.isArray(edit.css)||!Object.keys(edit.css).length)throw new Error('Invalid canvas text styles');
  seen.add(key);
  for(const [property,value] of Object.entries(edit.css)){
   if(!validValue(property,value))throw new Error('Invalid canvas text style value: '+property);
   // Imported semantic files may use either spelling; remove aliases before overriding.
   delete run.css[property.replace(/-([a-z])/g,(_m,c:string)=>c.toUpperCase())];
   run.css[property]=value;
  }
 }
}
/** Empty values remove overrides, revealing the original authored style. */
export function setCanvasTextStyle(page:Page,state:CanvasState,target:TextStyleTarget,patch:TextStylePatch|null):CanvasState {
 const index=canvasIndex(editCanvas(page,state));targetRun(target,index);assertLayerEditable([target.id],state.layers,index);
 const existing=state.textStyles?.find(e=>sameTextRun(e,target));
 const css:TextStylePatch=patch===null?{}:{...existing?.css,...patch};
 for(const key of Object.keys(css) as TextStyleKey[])if(css[key]==='')delete css[key];
 const textStyles=(state.textStyles??[]).flatMap(e=>sameTextRun(e,target)?Object.keys(css).length?[{...target,css}]:[]:[e]);
 if(!existing&&Object.keys(css).length)textStyles.push({...target,css});
 const {textStyles:_previous,...rest}=state;
 const next={...rest,...(textStyles.length?{textStyles}:{})};editCanvas(page,next);return next;
}
