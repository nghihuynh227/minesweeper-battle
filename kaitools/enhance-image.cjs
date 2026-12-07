const card=['enhance-image','Enhance Image','Images','Reduce light noise, sharpen soft edges, adjust brightness and contrast, and optionally double the dimensions. Compare and save locally.','enhance photo quality sharpen denoise reduce noise brightness contrast upscale 2x cải thiện chất lượng ảnh'];
const sliders=[['denoise','Noise reduction',0,80,28],['sharpen','Sharpen',0,85,35],['brightness','Brightness',-25,25,0],['contrast','Contrast',-30,35,8]].map(([id,label,min,max,value])=>`<label for="enh-${id}"><span>${label} <output for="enh-${id}" id="enh-${id}-value">${value}</output></span><input id="enh-${id}" type="range" min="${min}" max="${max}" value="${value}"></label>`).join('');
const body=`<section class="enhance" data-tool="enhance-image">
<p class="eyebrow">KAI WORKSPACE / IMAGES</p>
<h1>Enhance Image</h1>
<p>Make light noise less visible, crisp up edges, or adjust exposure. Everything runs on your device and the original file is never changed.</p>
<div class="panel enhance-controls">
  <div class="enhance-source"><label for="enh-input">Open an image</label><input id="enh-input" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"><button id="enh-example" type="button">Load example</button></div>
  <fieldset id="enh-settings" disabled><legend>Adjustments</legend><div class="enhance-sliders">${sliders}</div>
  <label class="enhance-check" for="enh-upscale"><input id="enh-upscale" type="checkbox"> 2× output dimensions</label>
  <div class="actions enhance-actions"><button type="button" class="primary" id="enh-run">Apply enhancement</button><button type="button" id="enh-reset">Reset adjustments</button><a id="enh-save" class="enhance-download" hidden>Download PNG</a></div></fieldset>
</div>
<p id="enh-status" class="status" role="status" aria-live="polite">Open a PNG, JPEG, or WebP to start.</p>
<section class="enhance-previews" aria-label="Image comparison" id="enh-preview" hidden>
  <figure class="panel"><figcaption>Before <small id="enh-before-size"></small></figcaption><div class="enhance-image"><img id="enh-before" alt="Original image preview"></div></figure>
  <figure class="panel"><figcaption>After <small id="enh-after-size"></small></figcaption><div class="enhance-image" id="enh-after-box"><span id="enh-placeholder">Apply enhancement to compare.</span><img id="enh-after" alt="Enhanced image preview" hidden></div></figure>
</section>
<p class="note">Use gentle settings on text, faces, and already-sharp images. 2× resizing adds pixels, not missing detail. Output is a PNG still image without the original metadata. Limits: 20 MB input, 8,000 pixels per edge and 12 megapixels after resizing.</p></section>`;
function render(c,{shell,write}){
 write(c[0],shell(c[1],c[3],body,'<link rel="stylesheet" href="/assets/enhance-image.css"><script type="module" src="/assets/enhance-image.mjs"></script>'));
}
module.exports={card,cards:[card],render};
