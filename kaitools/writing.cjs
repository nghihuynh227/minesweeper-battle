const cards=[
  ['grammar-checker','Grammar Checker','Writing','Find English grammar, spelling and punctuation issues, then review suggested fixes.','proofread spellcheck correct grammar punctuation proofreading'],
  ['rewrite-text','Rewrite Text','Writing','Polish your wording with clear, concise or professional phrasing.','paraphrase rephrase rewrite email sentence tone professional concise'],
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
  const labelRun=grammar?'Check grammar':rewrite?'Rewrite text':'Build update';
  const guide=grammar?'Check English only. Review suggestions for names and technical terms. The checker loads its language engine on first use.':rewrite?'Standard rewrite uses editing rules and grammar suggestions, not a generative model. It may leave text unchanged if it finds no clear edit. Review the result before sending.':'Your draft only uses the details you enter. It never sends a message.';
  const controls=compose?draft:raw('text','Your text','Paste or type English text here…')+(grammar?dialect:tone);
  const ai=rewrite?'<div id="ai-options" class="ai-options" hidden><button id="ai-run">Rewrite with browser AI</button><p class="note" id="ai-note">Optional: this uses your browser’s on-device model and may download it first.</p></div>':'';
  const results=grammar
    ?'<p class="note">Apply clear grammar fixes together, or review and apply one suggestion at a time. Ambiguous spelling is not changed automatically.</p><ul id="issues" class="issue-list" aria-label="Grammar suggestions"></ul><div class="actions"><button id="apply-safe" disabled>Apply safe fixes</button><button id="undo" disabled>Undo last fix</button><button id="copy" disabled>Copy checked text</button></div>'
    :label('result',rewrite?'Rewritten text':'Draft')+'<textarea id="result" spellcheck="false" placeholder="Your result will appear here."></textarea><div class="actions"><button id="copy" disabled>Copy result</button>'+(rewrite?'<button id="use-result" disabled>Use result as input</button>':'')+'</div>';
  write(id,shell(title,description,`<section data-tool="${id}">
    <a href="/#writing">← Writing tools</a><h1>${title}</h1><p>${description}</p><span class="badge">Processed on your device · No uploads</span>
    <div class="workspace toolspace writing">
      <section class="panel" aria-label="Writing input"><h2>${compose?'Your notes':'Original'}</h2>${controls}<div class="actions"><button class="primary" id="run">${labelRun}</button><button id="example">Load example</button><button id="clear">Clear</button></div>
      ${ai}<p class="note">${guide}</p></section>
      <section class="panel" aria-label="Results"><h2>${grammar?'Suggestions':'Result'}</h2>${grammar?'<p id="message" role="status" class="status" aria-live="polite">Enter text or load an example.</p>':''}${results}${grammar?'':'<p id="message" role="status" class="status" aria-live="polite">Enter text or load an example.</p>'}</section>
    </div>
    <h2>Related tools</h2><div class="grid">${tiles(cards.filter(c=>c[0]!==id))}</div></section>`,
    '<script type="module" src="/assets/writing.mjs"></script>'));
}
module.exports={cards,groups,render};
