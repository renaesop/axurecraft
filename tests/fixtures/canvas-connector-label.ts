import type {Page,Widget,ConnectorGeometry,ConnectorInfo} from '../../src/model.ts';

/** Original coordinates and SVG paths, independent of connector path generation. */
export function canvasConnectorLabelCases():Page[] {
 const node=(id:string,x:number,y:number):Widget=>({id,name:id,type:'Shape',kind:'shape',x,y,width:100,height:40,css:{background:'#edf4ff',border:'1px solid #345'},content:[],behaviors:[],source:{record:0,objectId:0,guid:id,className:'Shape'}});
 const edge=(id:string,routing:ConnectorInfo['routing'],x:number,y:number,width:number,height:number,geometry:ConnectorGeometry,path:string,start?:string,end?:string):Widget=>({
  ...node(id,x,y),type:'Connector',width,height,css:{},connection:{routing,start:start?{target:start,port:'right'}:{},end:end?{target:end,port:'left'}:{},geometry},
  content:[{kind:'vector',width:Math.max(1,width),height:Math.max(1,height),preserveAspectRatio:'none',gradients:[],markers:[],paths:[{data:path,fill:'none',fillOpacity:1,stroke:'#345',strokeWidth:2}]},
   {kind:'text',css:{left:`${geometry.label!.x-x-50}px`,top:`${geometry.label!.y-y-10}px`,right:'auto',bottom:'auto',width:'100px',height:'20px'},paragraphs:[{css:{'text-align':'center'},runs:[{text:'条件',css:{color:'#123456','font-weight':'bold'}},{text:' A',css:{'font-style':'italic'}}]}]}],
 });
 const straight=edge('label-straight','straight',140,60,160,0,{space:'parent',start:{x:140,y:60},end:{x:300,y:60},points:[],label:{x:220,y:60}},'M 0 0 L 160 0','a','b');
 const elbow=edge('label-elbow','orthogonal',140,160,160,100,{space:'parent',start:{x:140,y:160},end:{x:300,y:260},points:[{x:220,y:160},{x:220,y:260}],label:{x:220,y:210}},'M 0 0 L 80 0 L 80 100 L 160 100','oa','ob');
 const curve=edge('label-curve','curve',140,300,160,120,{space:'parent',start:{x:140,y:360},end:{x:300,y:360},points:[],controls:[{x:180,y:300},{x:260,y:420}],label:{x:220,y:360}},'M 0 60 C 40 0 120 120 160 60');
 const inner=edge('label-inner','straight',100,20,100,0,{space:'parent',start:{x:100,y:20},end:{x:200,y:20},points:[],label:{x:150,y:20}},'M 0 0 L 100 0','ga','gb');
 const group:Widget={...node('label-group',600,100),type:'Layer',kind:'group',width:300,height:100,css:{},children:[node('ga',0,0),node('gb',200,0),inner]};
 const legacy=structuredClone(straight);legacy.id='label-legacy';delete legacy.connection!.geometry;legacy.connection!.start={};legacy.connection!.end={};
 const noText=structuredClone(curve);noText.id='label-empty';noText.content=noText.content.filter(c=>c.kind!=='text');
 const dynamic=structuredClone(straight);dynamic.id='label-dynamic';dynamic.states=[];dynamic.connection!.start={};dynamic.connection!.end={};
 const page:Page={id:'connector-labels',name:'连线标签定位',file:'labels.html',width:1100,height:800,background:'#fff',behaviors:[],widgets:[node('a',40,40),node('b',300,40),node('oa',40,140),node('ob',300,240),straight,elbow,curve,group,legacy,noText,dynamic]};
 const second=structuredClone(page);second.id='connector-labels-second';second.name='第二页';
 return [page,second];
}
