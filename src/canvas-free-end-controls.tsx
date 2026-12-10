import type {CanvasPoint} from './model.ts';
import type {CanvasEndSide} from './canvas-free-end.ts';
export function CanvasFreeEndControls({side,value,disabled,changed,onChange}:{side:CanvasEndSide;value:CanvasPoint|undefined;disabled:boolean;changed:boolean;onChange:(point:CanvasPoint|null)=>void}) {
 const label=side==='start'?'起点':'终点';
 return <fieldset disabled={disabled} aria-label={label+'坐标'} style={{minWidth:0,margin:'12px 0'}}>
  <legend>{label}</legend><small>{disabled?'已连接、锁定或不支持的端点不可编辑。':'相对父容器的自由端点坐标。Enter/失焦应用，Escape 放弃输入。'}</small>
  {(['x','y'] as const).map(axis=>{const current=value?.[axis],name=label+' '+axis.toUpperCase();return <label key={axis}>{name}<input key={String(current)} aria-label={name} type="number" step="any" defaultValue={current??''}
   onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=String(current??'');e.currentTarget.blur();}}}
   onBlur={e=>{const next=e.currentTarget.valueAsNumber;e.currentTarget.value=String(current??'');if(value&&next!==current)onChange({...value,[axis]:next});}}/></label>;})}
  <button disabled={!changed} onMouseDown={e=>e.preventDefault()} onClick={()=>onChange(null)}>恢复原{label}</button>
 </fieldset>;
}
