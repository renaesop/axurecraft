import {canvasTextStyleCase} from './canvas-text-style.ts';
import type {Page,RichText} from '../../src/model.ts';

/** Original multi-paragraph fixture with mixed runs, a link, empty paragraph and CSS aliases. */
export function canvasParagraphCase():Page {
 const page=canvasTextStyleCase();page.id='paragraph-align';page.name='段落对齐';
 const note=page.widgets.find(w=>w.id==='isolated')!;note.width=240;note.height=160;
 const text=note.content[0] as RichText;
 text.paragraphs[0].css={textAlign:'right','line-height':'24px','margin-left':'8px'};
 text.paragraphs[1].css={'text-align':'center'};
 text.paragraphs.push({css:{'text-align':'left'},runs:[]});
 note.content.push({kind:'text',css:{top:'120px'},paragraphs:[{css:{'text-align':'left'},runs:[{text:'独立文本内容',css:{}}]}]});
 return page;
}
