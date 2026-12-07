const cards=[
 ['text-to-image','AI Text to Image','Cloud AI','Create an image from a written prompt with FLUX.1-schnell. Uses a public Hugging Face GPU queue.','ai image generator text prompt flux'],
 ['image-to-video','AI Image to Video','Cloud AI','Generate new frames from a still photo and a motion prompt using Wan2.2. Public preview with limited Hugging Face GPU access.','ai motion photo animate generative video mp4 wan'],
];
function render(card,{shell,write,tiles}){
 const [id,title,,desc]=card,video=id==='image-to-video';
 const provider=video?'https://huggingface.co/spaces/zerogpu-aoti/wan2-2-fp8da-aoti-faster':'https://huggingface.co/spaces/black-forest-labs/FLUX.1-schnell';
 const controls=video?
  '<label for="source-file">Source image</label><input type="file" id="source-file" accept="image/jpeg,image/png,image/webp"><p class="note">PNG, JPG or WebP, up to 12 MB. Use an image you have permission to upload.</p><img id="source-preview" alt="Source image preview" hidden><label for="duration">Clip length</label><select id="duration"><option value="1">1 second</option><option value="2" selected>2 seconds</option><option value="3">3 seconds</option></select>':
  '<label for="aspect">Image shape</label><select id="aspect"><option value="square">Square · 512 × 512</option><option value="landscape">Landscape · 768 × 512</option><option value="portrait">Portrait · 512 × 768</option></select>';
 const result=video?'<video id="generated" controls playsinline preload="metadata" hidden></video>':'<img id="generated" alt="AI-generated image" hidden>';
 const prompt=video?'Motion prompt':'Image prompt';
 const sent=video?'the image and motion prompt':'the prompt';
 write(id,shell(title,desc,`<section data-tool="${id}" lang="en">
  <a href="/#cloud-ai">← Cloud AI tools</a><h1>${title}</h1><p>${desc}</p><span class="badge">Cloud processing · Public preview</span>
  <div class="workspace toolspace cloud-media">
    <section class="panel" aria-label="Generation settings"><h2>Input</h2>${controls}
    <label for="cloud-prompt">${prompt}</label><textarea id="cloud-prompt" rows="4" maxlength="1000" placeholder="${video?'Describe how the scene should move…':'Describe the image you want to create…'}"></textarea>
    <label class="check cloud-consent"><input id="cloud-consent" type="checkbox"> I agree to send ${sent} to the public Hugging Face Space for generation.</label>
    <div class="actions"><button class="primary" id="generate">Generate ${video?'video':'image'}</button><button id="cloud-stop" hidden>Stop waiting</button><button id="cloud-example">Load example</button><button id="cloud-clear">Clear</button></div>
    <p class="note">Do not submit sensitive content. Shared GPU quotas apply. ${video?'Anonymous video runs may be unavailable; use the provider link for its sign-in options. ':''} Stopping ends the wait in KaiTools; the provider may still finish a queued job. <a href="${provider}" target="_blank" rel="noopener noreferrer">Open provider</a>.</p>
    </section>
    <section class="panel media-result" aria-label="Generation result"><h2>Result</h2>
    <p id="message" role="status" class="status" aria-live="polite">Nothing is uploaded until you choose Generate.</p>
    ${result}<a class="btn primary" id="cloud-save" download hidden>Download result</a>
    <p class="note">${video?'Wan2.2 generates new frames. For offline pan/zoom instead, use <a href="/animate-photo/">Animate Photo</a>.':'Generated with FLUX.1-schnell. Check the result and download it before leaving the page.'}</p>
    </section>
  </div><h2>Related tools</h2><div class="grid">${tiles(cards.filter(x=>x[0]!==id))}</div>
 </section>`, '<script type="module" src="/assets/cloud-media.mjs"></script>'));
}
module.exports={cards,render};
