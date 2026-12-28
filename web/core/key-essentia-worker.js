/* Classic worker. The pinned UMD distribution embeds WebAssembly and writes
   to exports. It needs no CDN, Python runtime or remote audio service. */
self.exports={};
importScripts('../vendor/essentia/essentia-wasm.umd.js','../vendor/essentia/essentia.js-core.min.js');
const engine=new Essentia(self.exports.EssentiaWASM);
const pitchClasses={A:0,'A#':1,Bb:1,B:2,C:3,'C#':4,Db:4,D:5,'D#':6,Eb:6,E:7,F:8,'F#':9,Gb:9,G:10,'G#':11,Ab:11};
self.onmessage=({data:{samples,sampleRate}})=>{
  // Reject silence and constant DC before invoking the native extractor.
  if(!samples.some(value=>Math.abs(value-samples[0])>.0001)){
    self.postMessage(null);return;
  }
  const audio=engine.arrayToVector(samples);
  try{
    const {key,scale,strength}=engine.KeyExtractor(audio,true,4096,2048,36,3500,60,32,.2,'temperley',sampleRate);
    const root=pitchClasses[key];
    const valid=Number.isInteger(root)&&['major','minor'].includes(scale)&&Number.isFinite(strength)&&strength>0;
    self.postMessage(valid?{root,quality:scale,strength}:null);
  }finally{audio.delete()}
};
