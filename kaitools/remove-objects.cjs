const card=['remove-objects','Remove Objects from Images','Images','Brush over an unwanted object, sticker, emoji or logo. Fill the selection from nearby pixels and download a PNG without uploading the image.','remove image object emoji logo sticker blemish brush eraser inpaint xóa vật thể ảnh nhãn dán'];
const body=`<section class="remover" data-tool="remove-objects">
<p class="eyebrow">KAI WORKSPACE / IMAGES</p>
<h1>Remove Objects from Images</h1>
<p>Brush over an object or overlay in an image you own or have permission to edit. This tool fills the selection from nearby pixels. It can’t recover what was hidden underneath.</p>
<div class="panel remover-controls">
  <div class="remover-file"><label for="remove-input">Open an image <span class="note">PNG, JPEG or WebP</span></label><input id="remove-input" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"></div>
  <button id="remove-example" type="button">Load example</button>
</div>
<section class="panel remover-editor" id="remove-editor" aria-label="Object removal editor" hidden>
  <div class="remover-toolbar">
    <div role="group" aria-label="Mask editing" class="remover-actions">
      <button id="remove-brush" type="button" aria-pressed="true">Brush</button><button id="remove-eraser" type="button" aria-pressed="false">Eraser</button>
      <button id="remove-undo" type="button" disabled>Undo</button><button id="remove-clear" type="button" disabled>Clear mask</button>
    </div>
    <label for="remove-size">Brush size <output id="remove-size-label" for="remove-size"></output><input id="remove-size" type="range" min="4" max="200" value="42"></label>
  </div>
  <p class="remover-help" id="remove-help">Paint just beyond the object’s edges, including its shadow. With the editor focused, use arrow keys to move the brush and Space to paint or erase.</p>
  <div class="remover-stage" id="remove-stage">
    <canvas id="remove-image" aria-hidden="true"></canvas>
    <canvas id="remove-mask" tabindex="0" aria-label="Paint the area to fill" aria-describedby="remove-help"></canvas>
    <span id="remove-cursor" aria-hidden="true" hidden></span>
  </div>
  <div class="remover-actions remover-footer">
    <button id="remove-run" class="primary" type="button" disabled>Fill selected area</button>
    <button id="remove-original" type="button" aria-pressed="false" disabled>Show original</button>
    <a id="remove-save" class="remover-download" hidden>Download PNG</a>
  </div>
</section>
<p class="status" id="remove-status" role="status"></p>
<p class="note">Runs on this device. Small selections on simple backgrounds work best. Large or detailed regions may look blurred or mismatched.</p>
</section>`;
function render(c,{shell,write}){
 const assets='<link rel="stylesheet" href="/assets/remove-objects.css"><script type="module" src="/assets/remove-objects.mjs"></script>';
 write(c[0],shell(c[1],c[3],body,assets));
}
module.exports={card,cards:[card],render};
