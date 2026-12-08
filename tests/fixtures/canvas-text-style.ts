import {flowCanvasCase} from './flow-canvas.ts';
import type {Page,RichText} from '../../src/model.ts';

/** Original fixture: mixed authored runs, aliases, links, table cells and locked groups. */
export function canvasTextStyleCase():Page {
 const page=flowCanvasCase();page.id='text-style';page.name='文字样式';
 const note=page.widgets.find(w=>w.id==='isolated')!;
 note.content=[{kind:'text',css:{'font-family':'serif','font-size':'14px'},paragraphs:[
  {css:{'text-align':'left'},runs:[
   {text:'样式编辑',css:{fontWeight:'bold',color:'#123456'},link:{behaviors:[]}},
   {text:'保留混合样式',css:{'font-size':'18px','font-style':'italic','text-decoration':'line-through'}},
  ]},
  {css:{'text-align':'right'},runs:[{text:'第二段落',css:{}}]},
 ]} satisfies RichText];
 page.widgets.find(w=>w.id==='entry-check')!.content.push({kind:'text',css:{left:'0px',top:'0px'},paragraphs:[{css:{},runs:[{text:'连接标签',css:{}}]}]});
 return page;
}
