const card=['animate-photo','Animate Photo','Video & Audio','Turn a still photo into a short video with a smooth zoom, pan or slide.','photo image to video ken burns motion zoom pan slide webm mp4 reel'];
function render([id,title,,description],{shell,write}){
 const body=`<section data-tool="${id}" class="animate-photo">
  <a href="/#video">← Video &amp; Audio tools</a><h1>${title}</h1><p>${description}</p>
  <span class="badge">Processed on your device · No uploads</span>
  <div class="workspace toolspace animate-workspace">
    <section class="panel" aria-label="Photo and settings">
      <h2>Photo &amp; motion</h2>
      <label for="photo">Choose a photo</label><input id="photo" type="file" accept="image/jpeg,image/png,image/webp">
      <p class="note" id="photo-info">JPG, PNG or WebP. Up to 15 MB and 25 megapixels.</p>
      <label for="motion">Motion preset</label>
      <select id="motion"><option value="zoom-in">Slow zoom in</option><option value="zoom-out">Slow zoom out</option><option value="pan">Gentle pan</option><option value="slide">Rise upward</option></select>
      <div class="fields">
        <div><label for="layout">Frame</label><select id="layout"><option value="wide">Wide · 16:9</option><option value="portrait">Vertical · 9:16</option><option value="square">Square · 1:1</option></select></div>
        <div><label for="duration">Duration (seconds)</label><input id="duration" type="number" inputmode="numeric" min="2" max="10" step="1" value="4"></div>
      </div>
      <div class="actions"><button type="button" id="render" class="primary" disabled>Export video</button><button type="button" id="animate-cancel" hidden>Cancel export</button><button type="button" id="example">Try demo photo</button><button type="button" id="animate-clear" disabled>Clear</button></div>
      <p class="note">Your image is cropped to fill the frame. Export takes about as long as the clip. Keep this tab open and visible.</p>
    </section>
    <section class="panel" aria-label="Animation preview and export">
      <h2>Preview</h2>
      <canvas id="animate-frame" width="1280" height="720" aria-label="Preview frame"></canvas>
      <progress id="animate-progress" max="100" value="0" aria-label="Export progress" hidden></progress>
      <p id="message" class="status" role="status" aria-live="polite">Choose a photo or try the demo.</p>
      <video id="video-output" controls playsinline preload="metadata" aria-label="Your exported video" hidden></video>
      <div class="actions"><a id="save" class="download" hidden>Download video</a></div>
    </section>
  </div>
  <h2>About this effect</h2><p>This tool moves the crop over one image. It does not generate new frames with AI or animate people in the photo. It exports silent video in MP4 or WebM, depending on browser support.</p>
 </section>`;
 write(id,shell(title,description,body,'<link rel="stylesheet" href="/assets/animate-photo.css"><script type="module" src="/assets/animate-photo.mjs"></script>'));
}
module.exports={card,render};
