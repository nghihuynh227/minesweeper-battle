const cards=[
['compress-image','Compress Image','Images','Reduce the file size of PNG, JPG or WebP images with a quality slider.','image compress jpeg reduce size'],
['resize-image','Resize Image','Images','Change width or height while keeping the original aspect ratio.','resize photo scale pixel'],
['convert-image','Convert Image','Images','Convert a still image to PNG, JPG or WebP.','image converter jpeg convert'],
['crop-image','Crop Image','Images','Center-crop to 1:1, 4:5, 16:9, 9:16 or a custom aspect ratio.','crop photo avatar'],
['rotate-image','Rotate and Flip Image','Images','Rotate by 90° or 180°, or mirror an image.','rotate flip photo mirror'],
['image-info','Image Info','Images','View pixel dimensions, format and file size.','image info metadata resolution'],
['video-frame','Capture Video Frame','Video & Audio','Pick a timestamp and download the frame as a PNG.','video screenshot frame snapshot'],
['trim-video','Trim Video','Video & Audio','Set a start and end point and export a new clip.','trim cut video shorts'],
['mute-video','Mute Video','Video & Audio','Export a video without sound while keeping the original file intact.','mute remove audio video'],
['extract-audio','Extract Audio from Video','Video & Audio','Save the audio from a video as a separate file.','extract audio sound mp4 webm'],
['video-info','Video Info','Video & Audio','View resolution, duration and file size.','video info duration resolution'],
['word-count','Word and Character Counter','Everyday','Count words, characters and lines.','word counter character count text writing'],
['clean-text','Clean Up Text','Everyday','Remove extra spaces, empty lines or duplicate lines.','text cleanup whitespace duplicate'],
['date-difference','Date Difference Calculator','Everyday','Count the days between two dates without time zone differences.','date calculator days calendar'],
['discount','Discount Calculator','Everyday','See the discounted price and how much you save.','discount sale calculator price money'],
['split-bill','Split Bill Calculator','Everyday','Divide a bill among people and include an optional service charge.','split bill calculator money tip'],
['unit-converter','Unit Converter','Everyday','Convert length, weight, volume and temperature.','unit converter kg km miles celsius fahrenheit'],
];
const groups={'Images':'images','Video & Audio':'video','Everyday':'daily-tools'};
const field=(id,label,body)=>'<label for="'+id+'">'+label+'</label>'+body;
const num=(id,label,value,attrs='')=>field(id,label,'<input id="'+id+'" type="number" inputmode="decimal" value="'+value+'" '+attrs+'>');
const select=(id,label,opts)=>field(id,label,'<select id="'+id+'">'+opts.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select>');
const formats=[['image/png','PNG'],['image/jpeg','JPG'],['image/webp','WebP']];
const imageModes={
'compress-image':select('format','Output format',[formats[2],formats[1]])+field('quality','Quality: <output id="q">78%</output>','<input id="quality" type="range" min="10" max="100" value="78">'),
'resize-image':select('dimension','Dimension to set',[['width','Width'],['height','Height']])+num('pixels','Pixels','1200','min="1" max="8192" step="1"'),
'convert-image':select('format','Output format',formats),
'crop-image':select('ratio','Center crop aspect ratio',[['1:1','1:1 · Square'],['4:5','4:5 · Portrait post'],['16:9','16:9 · Landscape'],['9:16','9:16 · Vertical'],['custom','Custom']])+'<div id="custom" class="fields" hidden>'+num('ratio-w','Width ratio','3','min="1" max="100" step="1"')+num('ratio-h','Height ratio','2','min="1" max="100" step="1"')+'</div>',
'rotate-image':select('rotation','Rotation',[['0','Do not rotate'],['90','90° clockwise'],['180','180°'],['270','90° counterclockwise']])+field('flip','Mirror after rotating','<select id="flip"><option value="none">Do not mirror</option><option value="x">Flip horizontally</option><option value="y">Flip vertically</option></select>'),
'image-info':'',
};
const videoModes={
'video-frame':num('at','Capture time (seconds)','0','min="0" step="0.01"')+'<button type="button" id="use-current">Use current playback time</button>',
'trim-video':'<div class="fields">'+num('start','Start (seconds)','0','min="0" step="0.01"')+num('end','End (seconds)','','min="0" step="0.01"')+'</div><div class="actions"><button id="mark-start">Set start to playback time</button><button id="mark-end">Set end to playback time</button></div>',
'mute-video':'','extract-audio':'','video-info':'',
};
const text=field('data','Text','<textarea id="data" placeholder="Paste your text here" maxlength="200000"></textarea>');
const quickModes={
'word-count':text,
'clean-text':text+select('mode','Cleanup method',[['spaces','Remove extra spaces on each line'],['blank','Remove empty lines'],['unique','Remove duplicate lines (keep first occurrence)']]),
'date-difference':'<div class="fields">'+field('from','Start date','<input id="from" type="date">')+field('to','End date','<input id="to" type="date">')+'</div>',
'discount':num('price','Original price (VND)','250000','min="0" max="1000000000000" step="1"')+num('percent','Discount (%)','20','min="0" max="100" step="0.01"'),
'split-bill':num('total','Bill subtotal (VND)','300000','min="0" max="1000000000000" step="1"')+'<div class="fields">'+num('people','Number of people','3','min="1" max="10000" step="1"')+num('fee','Service charge (%)','0','min="0" max="100" step="0.01"')+'</div>',
'unit-converter':select('family','Units of measurement',[['length','Length'],['mass','Weight'],['volume','Volume'],['temperature','Temperature']])+num('amount','Value','1','step="any"')+'<div class="fields">'+field('unit-from','From','<select id="unit-from"></select>')+field('unit-to','To','<select id="unit-to"></select>')+'</div>',
};
const info={
'compress-image':'Animated sources are flattened to a single frame. If your output is larger than the original, try a lower quality or keep the original.',
'convert-image':'JPG fills transparent pixels with white; PNG and WebP can preserve transparency. Animated inputs are flattened.',
'crop-image':'The crop stays centered. Preview the result before downloading.',
'resize-image':'Set one dimension; the other adjusts automatically. Output is PNG.',
'rotate-image':'Mirroring is applied after the rotation. Output is PNG.',
'image-info':'Dimensions reflect the orientation decoded by your browser.',
'video-frame':'Choose a valid playback time. Your browser must support the video codec.',
'trim-video':'Exports in real time, up to 90 seconds per clip. Keep this tab visible. The output format depends on your browser and is usually WebM.',
'mute-video':'Exports up to 90 seconds per clip. The original is not changed. Output format depends on browser support.',
'extract-audio':'Exports up to 90 seconds per clip as WebM, Ogg, or M4A, depending on your browser. This does not export MP3.',
'video-info':'Displays information the browser can read. It does not inspect bitrates or codecs.',
'word-count':'Word counts are based on whitespace-separated text; characters include spaces.',
'date-difference':'The start date is not included in the difference. The end date must be on or after the start date.',
'split-bill':'Any rounding remainder is shared in increments of 1 VND so the amounts add up.',
};
function render(card,{shell,tiles,write}) {
  const [id,title,group,desc]=card, image=id in imageModes, video=id in videoModes, quick=!image&&!video;
  const inspect=id.endsWith('-info'), kind=image?'image':video?'video':'quick';
  const guide=info[id] ? '<p class="note">'+info[id]+'</p>':'';
  const upload=quick?'':field('file',image?'Choose an image':'Choose a video','<input id="file" type="file" accept="'+(image?'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp':'video/*')+'">')+'<p class="note">'+(image?'PNG, JPG, WebP, GIF, AVIF and BMP · up to 30 MB and 24 MP.':'Browser-compatible video · up to 250 MB.')+'</p>';
  const inputs=(image?imageModes:video?videoModes:quickModes)[id];
  const result=quick?'<pre id="result" tabindex="0" class="readout" hidden></pre>':'<p id="details" class="note" hidden></p>'+(image?'<img id="preview" alt="Image preview" hidden>':'<video id="player" controls playsinline preload="metadata" hidden></video><img id="preview" alt="Captured frame preview" hidden><video id="video-output" controls playsinline hidden></video><audio id="audio-output" controls hidden></audio>');
  const progress=video&&!inspect&&id!=='video-frame'?'<progress id="progress" max="1" value="0" aria-label="Export progress" hidden></progress>':'';
  write(id,shell(title,desc,`<section data-tool="${id}"><a href="/#${groups[group]}">← ${group}</a><h1>${title}</h1><p>${desc}</p><span class="badge">Processed on your device · No uploads</span><div class="workspace toolspace">
  <section class="panel" aria-label="Settings">${upload}${inputs}${inspect?'':'<div class="actions"><button class="primary" id="run" '+(quick?'':'disabled')+'>'+(quick?'Calculate':id==='video-frame'?'Capture frame':'Process file')+'</button><button id="cancel" hidden>Cancel</button></div>'}${guide}</section>
  <section class="panel media-result" aria-label="Results"><h2>Result</h2>${result}${progress}<p id="message" role="status" class="status" aria-live="polite">${quick?'Enter your details to get started.':'Choose a file to get started.'}</p><div class="actions">${quick?'<button id="copy-result" disabled>Copy</button>':inspect?'':'<a id="save" class="btn primary" download hidden>Download result</a>'}</div></section></div>
  <h2>Related tools</h2><div class="grid">${tiles(cards.filter(c=>c[2]===group&&c[0]!==id).slice(0,4))}</div></section>`,`<script type="module" src="/assets/${kind}.mjs"></script>`));
}
module.exports={cards,groups,render};
