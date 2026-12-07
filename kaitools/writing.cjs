const cards=[
  ['grammar-checker','Grammar Checker','Writing','Find English grammar, spelling and punctuation issues, then review suggested fixes.','proofread spellcheck correct grammar punctuation proofreading'],
  ['rewrite-text','Rewrite Text','Writing','Rewrite English with an on-device AI model, or use a quick rule-based edit.','paraphrase rephrase rewrite email sentence tone professional concise'],
  ['status-update','Status Update Builder','Writing','Turn rough notes into a clear, ready-to-copy progress update.','draft writing daily report work status email completed next steps'],
];
const groups={Writing:'writing'};
const label=(id,text)=>'<label for="'+id+'">'+text+'</label>';
const raw=(id,text,placeholder='')=>label(id,text)+'<textarea id="'+id+'" maxlength="12000" spellcheck="false" placeholder="'+placeholder+'"></textarea>';
const input=(id,text,placeholder='')=>label(id,text)+'<input id="'+id+'" maxlength="150" placeholder="'+placeholder+'">';
const dialect=label('dialect','English spelling')+'<select id="dialect"><option value="0">American English</option><option value="1">British English</option><option value="2">Australian English</option><option value="3">Canadian English</option><option value="4">Indian English</option></select>';
const tone=label('tone','Tone')+'<select id="tone"><option value="clear">Clear and natural</option><option value="concise">Concise</option><option value="professional">Professional</option></select>';
const draft=[
  input('recipient','Recipient (optional)','e.g. Maya'),input('subject','Subject (optional)','e.g. QA progress update'),
  raw('completed','Completed','What is done?'),raw('current','In progress or blocked','What are you working on? What is blocked?'),
  raw('next','Next steps','What happens next?'),input('sender','Your name (optional)','e.g. Kai')
].join('');
function render(card,{shell,write,tiles}){
  const [id,title,_,description]=card, grammar=id==='grammar-checker',rewrite=id==='rewrite-text',compose=!grammar&&!rewrite;
  const labelRun=grammar?'Check grammar':rewrite?'Quick edit':'Build update';
  const guide=grammar?'Check English only. Review suggestions for names and technical terms. The checker loads its language engine on first use.':rewrite?'Quick edit uses language rules. Local AI writes a new draft from context. Review either result before sending.':'Your draft only uses the details you enter. It never sends a message.';
  const controls=compose?draft:raw('text','Your text','Paste or type English text here…')+(grammar?dialect:tone);
  const ai=rewrite?`<section class="local-model" aria-labelledby="local-title"><h3 id="local-title">Local AI · Qwen3 1.7B</h3><p class="note">First use downloads about 1.1 GB from Hugging Face. Your text stays on your device. Use desktop Chrome or Edge, preferably on Wi-Fi.</p>
    <div class="actions"><button class="primary" id="local-run">Download model &amp; rewrite</button><button id="local-stop" hidden>Cancel</button><button id="local-unload" hidden>Release model</button></div>
    <details><summary>Already downloaded the model?</summary><p class="note">Select the matching GGUF file from your device, then run the rewrite. The file is not uploaded. <a href="https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/Qwen3-1.7B-Q4_K_M.gguf" target="_blank" rel="noopener noreferrer">Model file (1.1 GB)</a></p>
    <label for="local-file">Use local model file</label><input type="file" id="local-file" accept=".gguf"></details></section>
    <div id="ai-options" class="ai-options" hidden><button id="ai-run">Use your browser’s built-in AI</button><p class="note" id="ai-note">This optional feature may require a separate model download.</p></div>`:'';
  const results=grammar
    ?'<p class="note">Apply clear grammar fixes together, or review and apply one suggestion at a time. Ambiguous spelling is not changed automatically.</p><ul id="issues" class="issue-list" aria-label="Grammar suggestions"></ul><div class="actions"><button id="apply-safe" disabled>Apply safe fixes</button><button id="undo" disabled>Undo last fix</button><button id="copy" disabled>Copy checked text</button></div>'
    :label('result',rewrite?'Rewritten text':'Draft')+'<textarea id="result" spellcheck="false" placeholder="Your result will appear here."></textarea><div class="actions"><button id="copy" disabled>Copy result</button>'+(rewrite?'<button id="use-result" disabled>Use result as input</button>':'')+'</div>';
  write(id,shell(title,description,`<section data-tool="${id}">
    <a href="/#writing">← Writing tools</a><h1>${title}</h1><p>${description}</p><span class="badge">Processed on your device · No uploads</span>
    <div class="workspace toolspace writing">
      <section class="panel" aria-label="Writing input"><h2>${compose?'Your notes':'Original'}</h2>${controls}${ai}<div class="actions"><button ${rewrite?'':'class="primary"'} id="run">${labelRun}</button><button id="example">Load example</button><button id="clear">Clear</button></div>
      <p class="note">${guide}</p></section>
      <section class="panel" aria-label="Results"><h2>${grammar?'Suggestions':'Result'}</h2>${grammar?'<p id="message" role="status" class="status" aria-live="polite">Enter text or load an example.</p>':''}${results}${grammar?'':'<p id="message" role="status" class="status" aria-live="polite">Enter text or load an example.</p>'}</section>
    </div>
    <h2>Related tools</h2><div class="grid">${tiles(cards.filter(c=>c[0]!==id))}</div></section>`,
    '<script type="module" src="/assets/writing.mjs"></script>'));
}
module.exports={cards,groups,render};
