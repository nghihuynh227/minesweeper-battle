import assert from 'node:assert/strict';
import test from 'node:test';
import {inpaint} from './assets/remove-objects.mjs';

function image(width,height,pixel,selected){
 const input=new Uint8ClampedArray(width*height*4),mask=new Uint8ClampedArray(input.length);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  input.set(pixel(x,y),i);mask[i+3]=selected(x,y)?255:0;
 }
 return {input,mask,result:()=>inpaint(input,mask,width,height)};
}

test('a masked bright object on a flat field is replaced without changing unselected pixels',()=>{
 const bg=[41,119,159,255],overlay=[255,0,180,255];
 const area=(x,y)=>x>=5&&x<=14&&y>=5&&y<=14;
 const {input,result}=image(20,20,(x,y)=>area(x,y)?overlay:bg,area);
 const {data,count}=result();
 assert.equal(count,100);
 assert.deepEqual([...data.slice((8*20+8)*4,(8*20+8)*4+4)],bg);
 assert.deepEqual([...input.slice((8*20+8)*4,(8*20+8)*4+4)],overlay);
 for(let i=0;i<400;i++)if(!area(i%20,Math.floor(i/20)))assert.deepEqual(data.slice(i*4,i*4+4),input.slice(i*4,i*4+4));
});

test('inpainting blends a gradient and handles selections touching an edge',()=>{
 const area=(x,y)=>x<=6&&y>=8&&y<=15;
 const {input,result}=image(30,30,(x,y)=>area(x,y)?[255,0,0,255]:[30+y*3,70+y*2,100,255],area);
 const {data,count}=result();assert.equal(count,56);
 const channel=(x,y)=>data[(y*30+x)*4];
 assert.ok(channel(0,9)<channel(0,14));
 assert.ok(Math.abs(channel(2,11)-63)<8);
 assert.deepEqual(data.slice(0,4),input.slice(0,4));
});

test('transparent backgrounds stay transparent, and full or empty masks are rejected',()=>{
 const selected=(x,y)=>x===1&&y===1;
 const {result}=image(3,3,(x,y)=>selected(x,y)?[255,25,15,255]:[15,55,65,0],selected);
 assert.deepEqual([...result().data.slice(16,20)],[0,0,0,0]);
 assert.throws(()=>image(3,3,()=>[0,0,0,255],()=>false).result(),/Brush over/);
 assert.throws(()=>image(3,3,()=>[0,0,0,255],()=>true).result(),/smaller area/);
});
