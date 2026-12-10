import type {CanvasPoint} from './model.ts';
export function CanvasConnectorLabelControls({value,disabled,onChange}:{value:CanvasPoint|undefined;disabled:boolean;onChange:(offset:CanvasPoint|null)=>void}) {
 const offset=value??{x:0,y:0};
 return <fieldset disabled={disabled} aria-label="连线标签位置" style={{minWidth:0,margin:'12px 0'}}>
  <legend>标签偏移</legend><small>相对原有标签位置，单位 px。移动节点时继续跟随连线。Enter/失焦应用，Escape 放弃输入。</small>
  {(['x','y'] as const).map(axis=>{const name='标签偏移 '+axis.toUpperCase(),current=offset[axis];return <label key={axis}>{name}<input key={current} aria-label={name} type="number" step="any" defaultValue={current}
   onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=String(current);e.currentTarget.blur();}}}
   onBlur={e=>{const next=e.currentTarget.valueAsNumber;e.currentTarget.value=String(current);if(next!==current)onChange({...offset,[axis]:next});}}/></label>;})}
  <button disabled={!value} onMouseDown={e=>e.preventDefault()} onClick={()=>onChange(null)}>恢复原标签位置</button>
 </fieldset>;
}
