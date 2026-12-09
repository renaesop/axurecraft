export function CanvasBatchSizeControls({disabled,onChange}:{disabled:boolean;onChange:(axis:'width'|'height',value:number)=>void}) {
 return <fieldset disabled={disabled} aria-label="批量尺寸" style={{minWidth:0,margin:'12px 0'}}>
  <legend>统一尺寸</legend>
  <small>只修改输入的轴，保持各对象左上角位置；同时选中组和成员时只缩放组。回车或失焦应用，Escape 放弃输入。</small>
  {(['width','height'] as const).map(axis=>{
   const label=axis==='width'?'批量宽度':'批量高度';
   return <label key={axis}>{label}<input aria-label={label} type="number" min={1} step="any" placeholder="输入 px，最小为 1" defaultValue=""
    onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value='';e.currentTarget.blur();}}}
    onBlur={e=>{const raw=e.currentTarget.value,value=e.currentTarget.valueAsNumber;e.currentTarget.value='';if(raw!=='')onChange(axis,value);}}/>
   </label>;
  })}
 </fieldset>;
}
