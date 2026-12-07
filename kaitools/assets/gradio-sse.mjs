function readBlock(block){
  let event='',data=[];
  for(const line of block.split(/\r?\n/)){
    if(line.startsWith('event:'))event=line.slice(6).trim();
    if(line.startsWith('data:'))data.push(line.slice(5).replace(/^ /,''));
  }
  const payload=data.join('\n');
  if(event==='error'){
    let parsed;
    try{parsed=JSON.parse(payload)}catch{}
    const detail=typeof parsed==='string'?parsed:typeof parsed?.error==='string'?parsed.error:'';
    if(/quota|gpu time|rate.limit/i.test(detail))throw Error('The public GPU quota was reached. Try the provider later.');
    if(/log in|sign.in|authenticate/i.test(detail))throw Error('The provider requires sign-in for this request. Open the provider.');
    throw Error('The public provider could not generate this result. Try a different prompt or try later.');
  }
  if(event==='complete'){
    try{return {output:JSON.parse(payload)}}catch{throw Error('Could not read the provider result.')}
  }
}
export async function readGradioOutput(body){
  const reader=body?.getReader();
  if(!reader)throw Error('This browser cannot read the generation status.');
  const decoder=new TextDecoder();
  let buffer='';
  try{
    while(true){
      const {value,done}=await reader.read();
      buffer+=done?decoder.decode():decoder.decode(value,{stream:true});
      if(buffer.length>1024*1024)throw Error('The provider sent an unexpected status response.');
      let next;
      while((next=/\r?\n\r?\n/.exec(buffer))){
        const result=readBlock(buffer.slice(0,next.index));
        if(result)return result.output;
        buffer=buffer.slice(next.index+next[0].length);
      }
      if(done){
        const result=readBlock(buffer);
        if(result)return result.output;
        break;
      }
    }
    throw Error('The provider closed the queue before sending a result.');
  }finally{
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
