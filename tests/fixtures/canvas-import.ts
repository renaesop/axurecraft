import type {Page} from '../../src/model.ts';

/** Original, public test data. Shared IDs exercise page-session isolation. */
export function canvasImportPages():Page[] {
 return ['import-a','import-b'].map((id,i)=>({
  id,file:id+'.html',name:i?'第二页':'第一页',behaviors:[],width:1000,height:600,background:'#ffffff',widgets:[{
   id:'note',name:'测试对象',type:'Shape',kind:'shape',x:100+i*100,y:60,width:160,height:60,
   css:{background:'#eef4ff'},content:[{kind:'text',css:{},paragraphs:[{css:{},runs:[{text:'可编辑文字',css:{}}]}]}],
   behaviors:[],source:{record:0,objectId:0,guid:'test-note',className:'Shape'},
  }],
 }));
}

/** Explicit document inputs, independent of the canvas document writer. */
export function canvasImportDocument(page:Page,sourceSha256:string,x:number):string {
 return JSON.stringify({schema:'axurecraft-canvas@6',sourceSha256,pageId:page.id,baseline:JSON.stringify(page),moves:[{id:'note',x,y:60}],texts:[],sizes:[]});
}
