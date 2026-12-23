const assert = require('node:assert/strict')
const wasm = require('node:child_process').execFileSync('python3',['-c',
    'import zipfile,sys;sys.stdout.buffer.write(zipfile.ZipFile("build/Sentrix-Saturation.mpk").read("mod.wasm"))'])
let rectangles=[],label='',value=null,size
const {exports:mod}=new WebAssembly.Instance(new WebAssembly.Module(wasm),{
  'peakstone:mods/hud@1.0.0':{
    'request-size':(w,h)=>size=[w,h],
    'draw-text':(p,n)=>label=Buffer.from(mod.memory.buffer,p,n).toString(),
    'fill-rect':(...args)=>rectangles.push(args)
  },
  'peakstone:mods/player-state@1.0.0':{
    food(p){
      const mem=new DataView(mod.memory.buffer)
      mem.setUint8(p,Number(value!==null))
      mem.setFloat32(p+8,value,true)
    }
  }
})
assert.equal(new DataView(mod.memory.buffer).getUint8(mod.init()),0)
assert.deepEqual(size,[108,20])
mod.tick();mod['on-event'](0,0,0);mod.render()
assert.equal(rectangles.length,0)
for(const [v,w] of [[-1,0],[0,0],[4.5,22],[10,50],[20,100],[30,100],[NaN,0]]){
  value=v;rectangles=[];mod.render()
  assert.equal(rectangles.length,3)
  assert.equal(rectangles[2][2],w)
  assert.equal(label,'Saturation')
}
console.log('Passed WASM lifecycle, missing player, fractional and edge-value HUD checks')
