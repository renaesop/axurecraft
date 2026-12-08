import test from 'node:test';
import assert from 'node:assert/strict';
import {CanvasImportReader} from '../src/canvas-import.ts';

function deferred(){
 let resolve!:(text:string)=>void,reject!:(error:Error)=>void;
 const promise=new Promise<string>((yes,no)=>{resolve=yes;reject=no;});
 return {promise,resolve,reject};
}

test('new requests supersede old reads regardless of completion order',async()=>{
 const reader=new CanvasImportReader(),a=deferred(),b=deferred();
 const first=reader.read(()=>a.promise);await Promise.resolve();
 const second=reader.read(()=>b.promise);await Promise.resolve();
 b.resolve('new document');const latest=await second;
 assert.equal(latest.status,'ready');if(latest.status==='ready')assert.equal(latest.text,'new document');
 assert.equal(reader.isCurrent(latest),true);
 a.resolve('old document');const stale=await first;
 assert.equal(stale.status,'cancelled');assert.equal(reader.isCurrent(stale),false);
});

test('edits or disposal cancel pending and already queued results; reopening still works',async()=>{
 const reader=new CanvasImportReader(),a=deferred();
 const pending=reader.read(()=>a.promise);await Promise.resolve();
 assert.equal(reader.cancel(),true);const cancelled=await pending;
 assert.equal(cancelled.status,'cancelled');assert.equal(reader.isCurrent(cancelled),false);
 a.reject(new Error('late failure'));
 const completed=await reader.read(async()=> 'reopened');
 assert.equal(completed.status,'ready');reader.cancel();assert.equal(reader.isCurrent(completed),false);
 assert.equal(reader.isCurrent(await reader.read(async()=> 'last document')),true);
});

test('cancel before reading avoids starting I/O; failures and timeouts allow retry',async()=>{
 const reader=new CanvasImportReader(5);let invoked=false;
 const cancelled=reader.read(async()=>{invoked=true;return 'unused';});reader.cancel();await cancelled;
 assert.equal(invoked,false);
 const failure=await reader.read(()=>{throw new Error('Read failed');});
 assert.equal(failure.status,'failed');if(failure.status==='failed')assert.equal(String(failure.error),'Error: Read failed');
 const late=deferred(),timedOut=await reader.read(()=>late.promise);
 assert.equal(timedOut.status,'failed');if(timedOut.status==='failed')assert.match(String(timedOut.error),/读取画布超时/);
 const success=await reader.read(async()=> 'retry');late.resolve('too late');
 assert.equal(success.status,'ready');if(success.status==='ready')assert.equal(success.text,'retry');
 assert.equal(reader.isCurrent(timedOut),false);
});
