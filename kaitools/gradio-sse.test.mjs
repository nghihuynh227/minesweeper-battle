import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readGradioOutput} from './assets/gradio-sse.mjs';
const stream=(...pieces)=>new ReadableStream({start(c){for(const p of pieces)c.enqueue(new TextEncoder().encode(p));c.close()}});
test('reads complete results when SSE lines are split across chunks',async()=>{
  const out=await readGradioOutput(stream('event: heartbeat\r\ndata: null\r\n\r\neve','nt: complete\r\ndata: [{"url":"/gradio_api/file=demo.webp"},42]\r\n','\r\n'));
  assert.equal(out[0].url,'/gradio_api/file=demo.webp');
  assert.equal(out[1],42);
});
test('returns an actionable quota error',async()=>{
  await assert.rejects(readGradioOutput(stream('event: error\ndata: "ZeroGPU quota exceeded"\n\n')),/quota/);
});
test('provider errors and closed queues do not appear as successes',async()=>{
  await assert.rejects(readGradioOutput(stream('event: error\ndata: null\n\n')),/could not generate/);
  await assert.rejects(readGradioOutput(stream('event: heartbeat\ndata: null\n\n')),/closed the queue/);
});
