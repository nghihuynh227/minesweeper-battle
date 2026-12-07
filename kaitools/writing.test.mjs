import test from 'node:test';
import assert from 'node:assert/strict';
import {polish,fixesForRewrite,keepsIdentifiers} from './assets/rewrite-rules.mjs';
test('concise rewrite removes boilerplate but keeps facts',()=>{
  assert.equal(polish('I would like to inform you that 3 tests passed in order to verify the fix.','concise'),
    '3 tests passed to verify the fix.');
});
test('professional tone de-duplicates adjacent requests',()=>{
  assert.equal(polish('i just wanted to check in. Please kindly let me know when you can.','professional'),
    'I’m following up. Please let me know when convenient.');
});
test('rewrite leaves ticket identifiers, links, and inline code unchanged',()=>{
  const before='as per your request, keep AOSDEV-4129 and 8.11.62.R02. See https://example.com/case/i and `in order to`.';
  const after=polish(before,'professional');
  assert.match(after,/^As requested/);
  assert.equal(keepsIdentifiers(before,after),true);
  assert.equal(keepsIdentifiers(before,after.replace('4129','4130')),false);
});
test('automatic grammar rewrite applies a single clear fix, not ambiguous spelling',()=>{
  const source='The tests is ready. AOSDEV-4129.';
  const issue=(start,end,problem,replacement,count=1)=>({start,end,problem,kind:'Grammar',category:'Grammar',count,suggestions:[{replacement,append:false}]});
  const end=source.indexOf('4129')+4;
  assert.equal(fixesForRewrite(source,[issue(10,12,'is','are'),issue(end-4,end,'4129','4130'),issue(13,18,'ready','done',2)]),
    'The tests are ready. AOSDEV-4129.');
});
test('work status language repairs an incomplete target without inventing one',async()=>{
  const {editingHints}=await import('./assets/rewrite-rules.mjs');
  const broken="Once the service is stable, I'll complete the regression cycle on  with the release build soon as possible.";
  const want="Once the service is stable, I'll complete the regression cycle using the release build as soon as possible.";
  assert.equal(editingHints(broken).length,2);
  assert.equal(fixesForRewrite(broken,editingHints(broken)),want);
  const okay='We carried on with the release build. Run on the staging system with the latest build as soon as possible.';
  assert.deepEqual(editingHints(okay),[]);
  assert.deepEqual(editingHints('Keep the literal `soon as possible` unchanged.'),[]);
});
test('rewrite recovers a missing apostrophe and a clipped time expression',async()=>{
  const {editingHints,mayBeUnfinished}=await import('./assets/rewrite-rules.mjs');
  const broken="After the service restarts, Ill complete the tests soon as .";
  assert.equal(polish(fixesForRewrite(broken,editingHints(broken))),"After the service restarts, I'll complete the tests as soon as possible.");
  assert.deepEqual(editingHints('Ill patients will be seen first.'),[]);
  assert.deepEqual(editingHints('We will start as soon as testing ends.'),[]);
  assert.deepEqual(editingHints("I'll complete the tests as soon as possible."),[]);
  assert.equal(mayBeUnfinished("I'll start as soon as the."),true);
  assert.equal(mayBeUnfinished("I'll start as soon as the network is ready."),false);
});
