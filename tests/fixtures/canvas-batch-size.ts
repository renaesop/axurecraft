import {canvasSelectionCase} from './canvas-selection.ts';
import type {Page,Widget} from '../../src/model.ts';

/** Original unequal boxes and a static group with literal geometry and a free connector end. */
export function canvasBatchSizeCases():Page[] {
 const page=canvasSelectionCase();page.id='batch-size';page.name='批量尺寸';
 const note=page.widgets.find(w=>w.id==='isolated')!;
 const child=(id:string,x:number,y:number,width:number,height:number):Widget=>({...structuredClone(note),id,name:id,x,y,width,height,behaviors:[],source:{record:-1,objectId:-1,guid:id,className:'Fixture'}});
 const group:Widget={...child('batch-group',500,300,200,100),kind:'group',type:'Layer',css:{},content:[],children:[child('nested-a',10,20,40,30),child('nested-b',100,40,60,20)]};
 const edge:Widget={id:'batch-edge',name:'批量尺寸连线',type:'Connector',kind:'shape',x:550,y:335,width:200,height:0,css:{},behaviors:[],source:{record:-1,objectId:-1,guid:'batch-edge',className:'Fixture'},
  connection:{routing:'straight',start:{target:'nested-a',port:2},end:{},geometry:{space:'parent',start:{x:550,y:335},end:{x:750,y:335},points:[]}},
  content:[{kind:'vector',width:200,height:1,gradients:[],markers:[],paths:[{data:'M 0 0 L 200 0',fill:'none',stroke:'#123456',strokeWidth:1}]}]};
 page.widgets.push(group,edge);
 const legacy=structuredClone(page);legacy.id='batch-legacy';legacy.name='旧连线几何';
 delete legacy.widgets.find(w=>w.id==='entry-check')!.connection!.geometry;
 return [page,legacy];
}
