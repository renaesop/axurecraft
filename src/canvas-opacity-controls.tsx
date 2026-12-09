export function CanvasOpacityControls({value,disabled,onChange}:{value:number|undefined;disabled:boolean;onChange:(opacity:number|null)=>void}) {
 const percent=value===undefined?'':String(value*100);
 return <fieldset disabled={disabled} aria-label="对象外观" style={{minWidth:0,margin:'12px 0'}}>
  <legend>不透明度</legend><small>0 为完全透明，100 为完全不透明；留空恢复原样。回车或失焦应用，Escape 放弃输入。</small>
  <label>不透明度（%）<input aria-label="不透明度（%）" key={percent} type="number" min={0} max={100} step="any" placeholder="原样" defaultValue={percent}
   onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=percent;e.currentTarget.blur();}}}
   onBlur={e=>{const raw=e.currentTarget.value,n=e.currentTarget.valueAsNumber,bad=e.currentTarget.validity.badInput;e.currentTarget.value=percent;if(!bad&&raw===percent)return;const next=bad?NaN:raw===''?null:n/100;if(next!==(value??null))onChange(next);}}/>
  </label>
  <button disabled={value===undefined} onMouseDown={e=>e.preventDefault()} onClick={()=>onChange(null)}>恢复原不透明度</button>
 </fieldset>;
}
