import type {Widget} from './model.ts';
import type {TableAxis} from './canvas-table-tracks.ts';

export function CanvasTableControls({widget,disabled,edited,onChange,onReset}:{widget:Widget;disabled:boolean;edited:boolean;onChange:(axis:TableAxis,track:number,value:number)=>void;onReset:()=>void}) {
 if(!widget.table)return null;
 return <fieldset disabled={disabled} aria-label="表格轨道" style={{minWidth:0,margin:'12px 0'}}>
  <legend>行高与列宽</legend><small>单位 px，最小为 1。回车或失焦应用，Escape 放弃输入。</small>
  {(['rowHeights','columnWidths'] as const).flatMap(axis=>widget.table![axis].map((value,i)=>{
   const name=(axis==='rowHeights'?'行高 ':'列宽 ')+(i+1);
   return <label key={axis+':'+i}>{name}<input key={widget.id+':'+value} aria-label={name} type="number" min={1} step="any" defaultValue={value}
    onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=String(value);e.currentTarget.blur();}}}
    onBlur={e=>{const next=e.currentTarget.valueAsNumber;e.currentTarget.value=String(value);if(next!==value)onChange(axis,i,next);}}/>
   </label>;
  }))}
  <button disabled={!edited} onClick={onReset}>恢复原表格轨道</button>
 </fieldset>;
}
