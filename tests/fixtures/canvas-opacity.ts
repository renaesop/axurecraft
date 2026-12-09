import {flowCanvasCase} from './flow-canvas.ts';
import type {Page,Widget} from '../../src/model.ts';

/** Original synthetic color swatch and static/dynamic targets; no external assets. */
export function canvasOpacityCases():Page[] {
 const page=flowCanvasCase();page.id='opacity';page.name='对象不透明度';page.background='#ffffff';
 const note=page.widgets.find(w=>w.id==='isolated')!;
 note.css={...note.css,opacity:'0.75'};
 const swatch:Widget={...structuredClone(note),id:'opacity-swatch',name:'红色样本',x:800,y:90,width:120,height:80,css:{background:'#ff0000',opacity:'0.8'},content:[]};
 note.y=10;
 page.widgets.push(swatch);
 page.widgets.push({...structuredClone(swatch),id:'opacity-image',name:'蓝色图片',kind:'image',type:'Image',x:960,css:{},content:[{kind:'image',asset:'assets/opacity-image.svg',alt:'蓝色样本'}]});
 page.widgets.push({...structuredClone(note),id:'dynamic-opacity',name:'动态只读',x:800,y:720,states:[]});
 const second=structuredClone(page);second.id='opacity-second';second.name='第二页';
 return [page,second];
}
