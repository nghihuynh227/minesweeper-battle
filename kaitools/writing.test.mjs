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
