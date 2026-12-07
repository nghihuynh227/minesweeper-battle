import test from 'node:test';
import assert from 'node:assert/strict';
import {enhancePixels,dimensions} from './assets/enhance-image.mjs';

test('gentle denoise reduces fine grain while preserving sharp boundaries and original bytes',async()=>{
  const w=20,h=12,original=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4,v=(x<10?70:185)+((x+y)%2?14:-14);
    original.set([v,v,v,255],i);
  }
  const copy=original.slice(),data=await enhancePixels(original,w,h,{denoise:80});
  let before=0,after=0;
  for(let i=0;i<original.length;i+=4){
    const mean=(i/4%w)<10?70:185;
    before+=Math.abs(original[i]-mean);after+=Math.abs(data[i]-mean);
  }
  assert.ok(after<before*0.85,`Noise score ${after} versus ${before}`);
  assert.ok(data[(5*w+10)*4]-data[(5*w+9)*4]>80);
  assert.deepEqual(original,copy);
});
test('sharpen changes a soft edge; brightness changes exposure without changing alpha',async()=>{
  const input=Uint8ClampedArray.from([40,40,40,255,60,60,60,255,170,170,170,255,190,190,190,128]);
  const edge=await enhancePixels(input,4,1,{sharpen:80});
  assert.ok(edge[4]<input[4]);assert.ok(edge[8]>input[8]);
  const bright=await enhancePixels(input,4,1,{brightness:10});
  assert.ok(bright[0]>input[0]);assert.equal(bright[15],128);
  assert.deepEqual(await enhancePixels(input,4,1),input);
});
test('upscale uses explicit edge and megapixel limits',()=>{
  assert.deepEqual(dimensions(400,300,2),{width:800,height:600});
  assert.throws(()=>dimensions(4001,200,2),/2×/);
  assert.throws(()=>dimensions(2000,1600,2),/12 MP/);
  assert.throws(()=>dimensions(8001,20),/size limit/);
});
