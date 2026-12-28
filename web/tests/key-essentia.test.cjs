const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const core=path.resolve(__dirname,'../core');
function loadWorker(){
 const ctx=vm.createContext({console,atob,TextDecoder,TextEncoder,performance,setTimeout,clearTimeout,location:{href:'https://localhost/core/key-essentia-worker.js'}});
 ctx.self=ctx;
 ctx.importScripts=(...files)=>files.forEach(file=>vm.runInContext(fs.readFileSync(path.resolve(core,file),'utf8'),ctx,{filename:file}));
 let result;
 ctx.postMessage=message=>{result=message};
 ctx.importScripts('key-essentia-worker.js');
 return (samples,sampleRate)=>{ctx.onmessage({data:{samples,sampleRate}});return result};
}
test('Bundled Essentia runs without network and handles C# minor with a prolonged dominant',()=>{
 const extract=loadWorker(),sampleRate=44100;
 const samples=new Float32Array(sampleRate*8);
 let offset=0;
 for(const [chord,duration] of [[[0,3,7],1],[[5,8,12],1],[[7,11,14],4],[[0,3,7],2]]){
  for(let i=0;i<duration*sampleRate;i++){
   samples[offset++]=chord.reduce((sum,n,k)=>sum+.17*Math.sin(2*Math.PI*110*2**((4+n)/12)*i/sampleRate)/(1+k*.2),0);
  }
 }
 assert.equal(extract(new Float32Array(sampleRate*2),sampleRate),null);
 const result=extract(samples,sampleRate);
 assert.equal(result.root,4);assert.equal(result.quality,'minor');
 assert.ok(Number.isFinite(result.strength));
});
