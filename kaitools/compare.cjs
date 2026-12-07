const filePanel=(id,label,side)=>`<section class="editor-panel pane-${side}">
  <div class="editor-top"><label for="${id}">${label}</label><label class="file-button" for="${id}-file">Open file</label>
  <input class="file-input" id="${id}-file" type="file" aria-label="Open ${label.toLowerCase()} file"></div>
  <textarea id="${id}" aria-describedby="compare-hint" spellcheck="false" maxlength="500000" placeholder="Paste or drop a text file here…"></textarea>
  <div class="editor-foot" id="${id}-count">0 lines</div></section>`;
const body=`<section class="compare" data-tool="text-diff">
  <div class="lead"><span class="eyebrow">KAI WORKSPACE / TEXT</span><h1>Compare Text</h1><p id="compare-hint">Paste two versions or open local text files. See added and removed lines without uploading anything.</p></div>
  <div class="compare-editors">${filePanel('input','Original text','before')}${filePanel('extra','Changed text','after')}</div>
  <div class="compare-bar">
    <div class="actions"><button class="primary" id="compare-run">Compare text</button><button id="compare-example">Load example</button><button id="compare-swap">Swap sides</button><button id="compare-clear">Clear</button></div>
    <label class="check"><input type="checkbox" id="ignore-spaces"> Ignore whitespace</label>
  </div>
  <p class="status" id="message" role="status" aria-live="polite"></p>
  <div id="diff-result" class="diff-result" hidden>
    <div class="diff-result-head"><h2>Differences</h2><label class="check"><input type="checkbox" id="changes-only"> Changes only</label></div>
    <div class="diff-head"><span>Original</span><span>Changed</span></div>
    <div id="diff-lines" class="diff-lines" role="region" aria-label="Line-by-line differences" tabindex="0"></div>
  </div></section>`;
const script='<script src="/assets/jsdiff/diff.min.js"></script><script type="module" src="/assets/compare.mjs"></script>';
module.exports={body,script};
