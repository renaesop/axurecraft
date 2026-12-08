export type CanvasReadResult={id:number}&({status:'ready';text:string}|{status:'failed';error:unknown}|{status:'cancelled'});

/** Only the latest request may apply. Cancellation also invalidates already queued results. */
export class CanvasImportReader {
 private version=0;
 private cancelPending:(()=>void)|undefined;
 private readonly timeoutMs:number;
 constructor(timeoutMs=30_000){this.timeoutMs=timeoutMs;}
 isCurrent(result:CanvasReadResult):boolean{return result.id===this.version;}
 cancel():boolean {
  ++this.version;
  const cancel=this.cancelPending;cancel?.();return !!cancel;
 }
 read(read:()=>Promise<string>):Promise<CanvasReadResult> {
  this.cancel();const id=this.version;
  return new Promise(resolve=>{
   let settled=false,timer:ReturnType<typeof setTimeout>|undefined;
   const finish=(result:CanvasReadResult)=>{
    if(settled)return;settled=true;clearTimeout(timer);
    if(this.cancelPending===cancel)this.cancelPending=undefined;
    resolve(result);
   };
   const cancel=()=>finish({id,status:'cancelled'});this.cancelPending=cancel;
   timer=setTimeout(()=>finish({id,status:'failed',error:new Error('读取画布超时，请重新打开文件')}),this.timeoutMs);
   // File.text cannot be physically aborted. Its late resolution/rejection is consumed and ignored.
   Promise.resolve().then(()=>{
    if(settled)return;
    return read().then(text=>finish({id,status:'ready',text}),error=>finish({id,status:'failed',error}));
   }).catch(error=>finish({id,status:'failed',error}));
  });
 }
}
