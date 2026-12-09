import {flowCanvasCase} from './flow-canvas.ts';
import {layoutTable} from '../../src/table.ts';
import type {Page,Widget} from '../../src/model.ts';

/** Original synthetic tables with independent borders, nested coordinates and free connector ends. */
export function canvasTableTracksCase():Page {
 const base=flowCanvasCase(),table=structuredClone(base.widgets.find(w=>w.id==='table')!);
 Object.assign(table,{x:100,y:80,name:'轨道编辑',table:{rowHeights:[30,50],columnWidths:[80,120]}});
 for(const [i,cell] of table.children!.entries()){
  cell.css={'border-width':'0px','--rp-cell-left-width':'1px','--rp-cell-left-color':'#123456','--rp-cell-right-width':'2px','--rp-cell-right-color':'#654321',background:i%2?'#eef4ff':'#ffffff'};
  cell.behaviors=[];
  cell.content=[{kind:'text',css:{},paragraphs:[{css:{'text-align':'center'},runs:[{text:'单元格 '+i,css:{color:'#123456'},link:{behaviors:[]}}]}]}];
 }
 Object.assign(table,layoutTable(table));
 const nested=structuredClone(table);nested.id='nested-table';nested.x=20;nested.y=30;
 nested.children!.forEach((w,i)=>w.id='nested-cell-'+i);
 const group:Widget={...structuredClone(base.widgets.find(w=>w.id==='group')!),x:400,y:300,width:240,height:140,children:[nested]};
 const edge=(id:string,target:string,start:{x:number;y:number},end:{x:number;y:number},path:string):Widget=>({
  id,name:id,type:'Connector',kind:'shape',x:start.x,y:start.y,width:end.x-start.x,height:end.y-start.y,css:{},behaviors:[],source:{record:-1,objectId:-1,guid:id,className:'Fixture'},
  connection:{routing:'straight',start:{target,port:2},end:{},geometry:{space:'parent',start,end,points:[]}},
  content:[{kind:'vector',width:end.x-start.x,height:Math.max(1,end.y-start.y),gradients:[],markers:[],paths:[{data:path,fill:'none',stroke:'#123456',strokeWidth:1}]}],
 });
 const page:Page={...base,id:'table-tracks',name:'表格轨道',widgets:[table,group,
  edge('table-edge','table',{x:300,y:120},{x:370,y:120},'M 0 0 L 70 0'),
  edge('cell-edge','cell-3',{x:300,y:135},{x:370,y:200},'M 0 0 L 70 65'),
  edge('nested-edge','nested-cell-3',{x:620,y:385},{x:700,y:450},'M 0 0 L 80 65'),
 ]};
 const bent=page.widgets.find(w=>w.id==='nested-edge')!;bent.connection!.routing='orthogonal';
 bent.connection!.geometry!.points=[{x:660,y:385},{x:660,y:410},{x:680,y:410},{x:680,y:450}];
 const vector=bent.content[0];if(vector.kind==='vector')vector.paths[0].data='M 0 0 L 40 0 L 40 25 L 60 25 L 60 65 L 80 65';
 return page;
}
