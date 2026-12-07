// MediaRecorder emits a streaming WebM header without a duration. Add it to the
// live header when it has no precomputed indexes, without copying video payload.
export async function withWebmDuration(blob,seconds){
  if(!/\/webm\b/i.test(blob.type)||!Number.isFinite(seconds)||seconds<=0)return blob;
  const b=new Uint8Array(await blob.slice(0,65536).arrayBuffer());
  function ebml(at,id=false){
    if(at<0||at>=b.length||!b[at])return null;
    let mask=128,n=1;
    while(!(b[at]&mask)){mask>>=1;n++}
    if(at+n>b.length||n>(id?4:8))return null;
    let x=BigInt(id?b[at]:b[at]&(mask-1));
    for(let i=1;i<n;i++)x=x*256n+BigInt(b[at+i]);
    if(!id&&x===(1n<<BigInt(n*7))-1n)return {end:at+n,unknown:true};
    if(x>BigInt(Number.MAX_SAFE_INTEGER))return null;
    return {end:at+n,value:Number(x)};
  }
  function elem(at){
    const id=ebml(at,true);if(!id)return null;
    const len=ebml(id.end);if(!len)return null;
    return {id:id.value,lenAt:id.end,start:len.end,end:len.end+len.value,unknown:len.unknown};
  }
  const header=elem(0),segment=header?.id===0x1a45dfa3&&elem(header.end);
  if(segment?.id!==0x18538067||!segment.unknown)return blob;
  const info=elem(segment.start);
  if(info?.id!==0x1549a966||info.unknown||info.end>b.length)return blob;
  let scale=1e6;
  for(let i=info.start;i<info.end;){
    const el=elem(i);
    if(!el||el.unknown||el.end>info.end||el.id===0x4489||el.id===0xbf)return blob;
    if(el.id===0x2ad7b1){
      if(el.end-el.start>6)return blob;
      scale=0;for(let j=el.start;j<el.end;j++)scale=scale*256+b[j];
    }
    i=el.end;
  }
  if(!scale)return blob;
  const duration=new Uint8Array(11);
  duration.set([0x44,0x89,0x88]);
  new DataView(duration.buffer).setFloat64(3,seconds*1e9/scale);
  const size=info.end-info.start+duration.length;
  const width=size<127?1:size<16383?2:3;
  const sizeBytes=new Uint8Array(width);
  for(let i=width-1,x=size;i>=0;i--,x>>=8)sizeBytes[i]=x&255;
  sizeBytes[0]|=1<<(8-width);
  return new Blob([b.subarray(0,info.lenAt),sizeBytes,b.subarray(info.start,info.end),duration,blob.slice(info.end)],{type:blob.type});
}
