import {$,tool,status} from './common.mjs';
import {polish,fixesForRewrite,keepsIdentifiers,editingHints,mayBeUnfinished} from './rewrite-rules.mjs';
const CAP=12000;
const grammar=tool==='grammar-checker', rewrite=tool==='rewrite-text';
const draftKeys=['recipient','subject','completed','current','next','sender'];
const undo=[];
const pending=new Map();
let worker=null,seq=0,working=false,abortAI,localAbort,localModule,checkedSource='',checkedIssues=[];
const make=(tag,text,cls='')=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el};
function stopWorker(message){
  worker?.terminate();worker=null;
  for(const [id,p] of pending){pending.delete(id);clearTimeout(p.timer);p.reject(Error(message))}
}
function check(text,d=0){
  if(!worker){
    worker=new Worker(new URL('./grammar-worker.mjs',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
      const p=pending.get(data.id);if(!p)return;
      pending.delete(data.id);clearTimeout(p.timer);
      data.error?p.reject(Error(data.error)):p.resolve(data);
    };
    worker.onerror=()=>stopWorker('Could not start the grammar engine. Try again in a recent browser.');
  }
  return new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>stopWorker('The grammar engine took too long to respond. Try again.'),45000);
    pending.set(id,{resolve,reject,timer});
    worker.postMessage({id,text,d});
  });
}
function lock(on){
  working=on;$('run').disabled=on;$('clear').disabled=on;$('example').disabled=on;
  if($('text'))$('text').readOnly=on;
  if($('tone'))$('tone').disabled=on;
  if($('dialect'))$('dialect').disabled=on;
  if($('undo'))$('undo').disabled=on||!undo.length;
  if($('apply-safe'))$('apply-safe').disabled=on||safeResult()===checkedSource;
  if($('ai-run'))$('ai-run').disabled=on;
  if($('local-run')){
    $('local-run').disabled=on;$('local-unload').disabled=on;$('local-file').disabled=on;
    $('local-stop').hidden=!localAbort;
  }
  if($('use-result'))$('use-result').disabled=on||!$('result').value.trim();
  if($('ai-cancel'))$('ai-cancel').hidden=!abortAI;
}
function showResult(value,note,warning=false){
  $('result').value=value;
  $('copy').disabled=!value.trim();
  if($('use-result'))$('use-result').disabled=!value.trim();
  status(note,warning);
}
function safeResult(){
  if(!checkedSource || $('text')?.value!==checkedSource)return checkedSource;
  const next=fixesForRewrite(checkedSource,checkedIssues);
  return next.length<=CAP&&keepsIdentifiers(checkedSource,next)?next:checkedSource;
}
function applyText(next,source){
  undo.push(source);if(undo.length>20)undo.shift();
  $('text').value=next;runGrammar();
}
function renderIssues(items,source,limit){
  checkedSource=source;checkedIssues=items;
  const list=$('issues');
  list.replaceChildren();
  const entries=items.sort((a,b)=>a.start-b.start).slice(0,60);
  status(entries.length?(limit||items.length>60?'Showing the first '+entries.length+' suggestions.':entries.length+' '+(entries.length===1?'suggestion':'suggestions')+' found.'):
    'No issues found. Review names, facts, and wording before sending.');
  for(const item of entries){
    const li=make('li','','issue');
    const line=1+(source.slice(0,item.start).match(/\n/g)||[]).length;
    li.append(make('small',item.category+' · Line '+line),make('p',item.message));
    if(item.problem)li.append(make('mark',item.problem.trim()?item.problem:'Whitespace'));
    if(item.suggestions.length){
      const actions=make('div','','actions');
      for(const edit of item.suggestions){
        const label=edit.append?'Add “'+edit.replacement+'”':edit.replacement?'Use “'+edit.replacement+'”':'Remove';
        const button=make('button',label);
        button.type='button';
        button.onclick=()=>{
          if(working||$('text').value!==source)return;
          const next=source.slice(0,item.start)+(edit.append?item.problem:'')+edit.replacement+source.slice(item.end);
          if(next.length>CAP){status('This change would exceed the 12,000 character limit.',true);return}
          applyText(next,source);
        };
        actions.append(button);
      }
      li.append(actions);
    }
    list.append(li);
  }
}
async function runGrammar(){
  if(working)return;
  const text=$('text').value;
  if(!text.trim()){status('Enter some English text before checking.',true);$('text').focus();return}
  $('issues').replaceChildren();checkedSource='';checkedIssues=[];lock(true);
  status(worker?'Checking grammar…':'Loading the grammar engine for the first time…');
  try{
    const {issues,limit}=await check(text,Number($('dialect').value));
    renderIssues(issues,text,limit);$('copy').disabled=false;
  }catch(error){status(error.message,true)}
  finally{lock(false)}
}
async function runRewrite(){
  if(working)return;
  const original=$('text').value;
  if(!original.trim()){status('Enter some English text to rewrite.',true);$('text').focus();return}
  const fixed=fixesForRewrite(original,editingHints(original));
  let result=polish(fixed,$('tone').value),checked=false;
  lock(true);status('Polishing your text…');
  try{
    const {issues}=await check(result);
    const candidate=fixesForRewrite(result,issues);
    if(keepsIdentifiers(result,candidate))result=candidate;
    checked=true;
  }catch{/* The style editor still works if the grammar engine fails. */}
  finally{
    lock(false);
    if(!keepsIdentifiers(original,result))result=original;
    const unfinished=mayBeUnfinished(result);
    showResult(result,unfinished?'The ending may be incomplete. Add the event after “as soon as”.':
      result===original?'No clear edits found. Your text is unchanged.':
      checked?'Rewrite ready. Review the changes before using it.':
      'Style edits are ready. The grammar engine was unavailable.',unfinished);
  }
}
function buildUpdate(){
  const field=id=>$(id).value.trim();
  const section=(label,id)=>{
    if(!field(id))return '';
    return label+'\n'+field(id).split(/\r?\n/).map(s=>s.trim().replace(/^(?:[-*•] |\d+[.)] )/,'')).filter(Boolean)
      .map(s=>'- '+s[0].toUpperCase()+s.slice(1)+( /[.!?]$/.test(s)?'':'.')).join('\n');
  };
  const sections=[section('Completed','completed'),section('In progress / blockers','current'),section('Next steps','next')].filter(Boolean);
  if(!sections.length){status('Enter at least one note to build a draft.',true);$('completed').focus();return}
  const intro=field('recipient')?'Hi '+field('recipient')+',\n\nHere is my progress update:':'Here is my progress update:';
  showResult([field('subject')?'Subject: '+field('subject'):'',intro,...sections,field('sender')?'Best regards,\n'+field('sender'):''].filter(Boolean).join('\n\n'),'Draft ready. You can edit it before copying.');
}
$('run').onclick=grammar?runGrammar:rewrite?runRewrite:buildUpdate;
const example=grammar?'i recieved the report. The results is not ready, and we need to check teh numbers.':
  'I would like to inform you that the first round of testing is complete. At this point in time, we are reviewing 3 results in order to prepare the report.';
$('example').onclick=()=>{
  if($('text')){$('text').value=example;if(rewrite)$('tone').value='concise';else undo.length=0}
  else {
    const notes=['Maya','QA status update','Finished the browser checks on version 1.4.2','Reviewing two intermittent test failures','Rerun both cases and share the results','Kai'];
    draftKeys.forEach((k,i)=>$(k).value=notes[i]);
  }
  if(rewrite){$('text').focus();status('Example loaded. Choose Local AI or Quick edit.')}else $('run').click();
};
$('clear').onclick=()=>{
  if($('text'))$('text').value='';else for(const id of draftKeys)$(id).value='';
  if($('result'))$('result').value='';
  if($('issues'))$('issues').replaceChildren();
  undo.length=0;checkedSource='';checkedIssues=[];
  $('copy').disabled=true;lock(false);status('Cleared.');
  ($('text')||$('recipient')).focus();
};
$('copy').onclick=async()=>{
  const field=grammar?$('text'):$('result');
  if(!field.value.trim())return;
  try{await navigator.clipboard.writeText(field.value);status('Copied.')}
  catch{field.focus();field.select();status('Clipboard access failed. Use your usual copy shortcut.',true)}
};
if(grammar){
  $('apply-safe').onclick=()=>{
    if(working||checkedSource!==$('text').value)return;
    const result=safeResult();
    if(result!==checkedSource)applyText(result,checkedSource);
  };
  $('undo').onclick=()=>{if(!working&&undo.length){$('text').value=undo.pop();runGrammar()}};
  $('dialect').onchange=()=>{if($('text').value.trim())runGrammar()};
  $('text').oninput=()=>{undo.length=0;checkedSource='';checkedIssues=[];$('undo').disabled=true;$('apply-safe').disabled=true;$('issues').replaceChildren();status('Text changed. Check grammar again.');$('copy').disabled=true};
}
if($('result'))$('result').oninput=()=>{
  $('copy').disabled=!$('result').value.trim();
  if($('use-result'))$('use-result').disabled=!$('result').value.trim()||working;
};
if(rewrite){
  const drawLocal=()=>{
    const ready=localModule?.localModelReady();
    $('local-run').textContent=ready?'Rewrite with local AI':$('local-file').files.length?'Load file & rewrite':'Download model & rewrite';
    $('local-unload').hidden=!ready;
  };
  $('local-file').onchange=drawLocal;
  $('local-stop').onclick=()=>localAbort?.abort();
  $('local-unload').onclick=async()=>{
    if(working||!localModule)return;
    lock(true);
    try{await localModule.unloadLocalModel();status('Model released. Downloaded files may remain in your browser storage.')}
    finally{drawLocal();lock(false)}
  };
  $('local-run').onclick=async()=>{
    if(working)return;
    const original=$('text').value.trim();
    if(!original||original.length>2500){status('Enter between 1 and 2,500 characters for local AI.',true);$('text').focus();return}
    const file=$('local-file').files[0];
    localAbort=new AbortController();
    const signal=localAbort.signal,tone=$('tone').value;
    lock(true);$('result').value='';$('copy').disabled=true;
    status('Starting local AI…');
    let last='';
    const report=message=>{if(message!==last&&!signal.aborted){last=message;status(message);$('local-run').textContent=message.replace(/\. Keep this tab open…$/,'…')}};
    try{
      localModule ||= await import('./local-rewriter.mjs');
      const result=await localModule.localRewrite(original,{tone,signal,report,file});
      const verified=keepsIdentifiers(original,result);
      showResult(result,verified?'Local AI draft ready. Review the wording before using it.':
        'Review carefully: a number, link, or technical identifier changed in the AI draft.',!verified);
    }catch(e){
      const detail=e?.message||'';
      const network=/download|fetch|network|Failed to load model|CORS/i.test(detail);
      const storage=/no space|quota|storage is full/i.test(detail+' '+(e?.name||''));
      if(!signal.aborted&&(network||storage))$('local-file').closest('details').open=true;
      status(signal.aborted?'Local AI rewrite canceled.':storage?
        'Your browser does not have enough site storage. Use a regular tab, or download and select the GGUF file below.':network?
        'Could not download or open the model. Try again, or download and select the GGUF file below.':
        'Local AI could not finish. '+detail,!signal.aborted);
    }finally{
      localAbort=null;drawLocal();lock(false);
    }
  };
  $('use-result').onclick=()=>{
    if(working||!$('result').value.trim())return;
    if($('result').value.length>CAP){status('The result exceeds the 12,000 character input limit.',true);return}
    $('text').value=$('result').value;$('text').focus();status('Result moved to the input.');
  };
  const rewriter=globalThis.Rewriter;
  if(rewriter?.availability){
    const cancel=make('button','Cancel browser AI');cancel.id='ai-cancel';cancel.hidden=true;
    cancel.onclick=()=>abortAI?.abort();
    $('ai-options').append(cancel);
    rewriter.availability({expectedInputLanguages:['en'],outputLanguage:'en'}).then(state=>{
      if(['available','downloadable','downloading'].includes(state)){
        $('ai-options').hidden=false;
        if(state==='available')$('ai-note').textContent='Optional: uses the AI model already available in your browser. Text is not uploaded.';
      }
    }).catch(()=>{});
    $('ai-run').onclick=async()=>{
      if(working)return;
      const original=$('text').value.trim();
      if(!original||original.length>4000){status('Browser AI needs between 1 and 4,000 characters.',true);return}
      const tone=$('tone').value;
      abortAI=new AbortController();const signal=abortAI.signal;lock(true);
      status('Preparing your browser’s on-device AI…');
      let session;
      try{
        session=await rewriter.create({
          expectedInputLanguages:['en'],expectedContextLanguages:['en'],outputLanguage:'en',signal,
          tone:tone==='professional'?'more-formal':'as-is',length:tone==='concise'?'shorter':'as-is',
          format:'plain-text',sharedContext:'Rewrite the user’s text in clear natural English. Preserve names, identifiers, dates, numbers and facts. Output only the rewritten text.',
          monitor(m){m.addEventListener('downloadprogress',e=>status('Downloading browser AI: '+Math.floor(e.loaded*100)+'%.'))}
        });
        status('Rewriting on your device…');
        const edited=(await session.rewrite(original,{signal})).trim();
        if(!edited||!keepsIdentifiers(original,edited))throw Error('The AI changed an identifier or number. Use the standard rewrite instead.');
        showResult(edited,'Browser AI rewrite ready. Review facts and names before using it.');
      }catch(e){status(signal.aborted?'Browser AI rewrite canceled.':e.message||'Browser AI was unavailable. Use the standard rewrite instead.',!signal.aborted)}
      finally{session?.destroy();abortAI=null;lock(false)}
    };
  }
}
