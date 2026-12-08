import {sameTextRun,type CanvasTextStyle,type TextStyleKey,type TextStylePatch,type TextStyleTarget} from './canvas-text-style.ts';

export function CanvasTextStyleControls({target,styles,disabled,onChange}:{target:TextStyleTarget;styles?:CanvasTextStyle[];disabled:boolean;onChange:(patch:TextStylePatch|null)=>void}) {
 const css=styles?.find(edit=>sameTextRun(edit,target))?.css??{};
 const label=`${target.content+1}.${target.paragraph+1}.${target.run+1}`;
 return <fieldset disabled={disabled} aria-label={'文字样式 '+label} style={{minWidth:0,margin:'12px 0'}}>
  <legend>文字样式 {label}</legend>
  <small>留空或选择“原样”保留原文字样式。字体需已安装在当前电脑。</small>
  {([['font-family','字体'],['font-size','字号'],['color','文字颜色']] as const).map(([key,name])=>{
   const value=key==='font-size'?css[key]?.replace(/px$/,'')??'':css[key]??'';
   return <label key={key}>{name}<input aria-label={name+' '+label} key={target.id+':'+value} defaultValue={value}
    type={key==='font-size'?'number':'text'} min={key==='font-size'?1:undefined} max={key==='font-size'?512:undefined} step={key==='font-size'?'any':undefined}
    placeholder={key==='color'?'原样；如 #123456':key==='font-family'?'原样；如 Arial, sans-serif':'原样'}
    onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=value;e.currentTarget.blur();}}}
    onBlur={e=>{const next=e.currentTarget.value.trim();e.currentTarget.value=value;if(next!==value)onChange({[key]:key==='font-size'&&next?next+'px':next});}}/>
   </label>;
  })}
  {([
   ['font-weight','字重',[['normal','常规'],['bold','粗体']]],
   ['font-style','字形',[['normal','常规'],['italic','斜体']]],
   ['text-decoration','下划线',[['none','无'],['underline','下划线']]],
  ] as [TextStyleKey,string,[string,string][]][]).map(([key,name,options])=><label key={key}>{name}<select aria-label={name+' '+label} value={css[key]??''} onChange={e=>onChange({[key]:e.target.value})}>
   <option value="">原样</option>{options.map(([value,text])=><option key={value} value={value}>{text}</option>)}
  </select></label>)}
  <button disabled={!Object.keys(css).length} onClick={()=>onChange(null)}>恢复原文字样式 {label}</button>
 </fieldset>;
}
