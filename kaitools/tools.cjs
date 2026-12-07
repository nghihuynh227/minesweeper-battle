const cards=[
['compress-image','Nén ảnh','Hình ảnh','Giảm dung lượng JPG, PNG hoặc WebP với thanh chất lượng.','image compress giảm dung lượng jpeg'],
['resize-image','Đổi kích thước ảnh','Hình ảnh','Chỉnh chiều rộng hoặc chiều cao, giữ đúng tỷ lệ ảnh.','resize photo scale pixel'],
['convert-image','Đổi định dạng ảnh','Hình ảnh','Chuyển ảnh tĩnh sang PNG, JPG hoặc WebP.','image converter jpeg convert'],
['crop-image','Cắt ảnh','Hình ảnh','Cắt giữa ảnh theo tỷ lệ 1:1, 4:5, 16:9, 9:16 hoặc tỷ lệ tùy chọn.','crop photo avatar'],
['rotate-image','Xoay và lật ảnh','Hình ảnh','Xoay 90°, 180° hoặc lật gương.','rotate flip photo mirror'],
['image-info','Xem thông tin ảnh','Hình ảnh','Xem kích thước pixel, định dạng và dung lượng file.','image info metadata resolution'],
['video-frame','Chụp ảnh từ video','Video & âm thanh','Chọn thời điểm và tải khung hình PNG.','video screenshot frame snapshot'],
['trim-video','Cắt đoạn video','Video & âm thanh','Chọn điểm đầu và cuối rồi xuất đoạn video mới.','trim cut youtube short'],
['mute-video','Tắt tiếng video','Video & âm thanh','Xuất video không có âm thanh, không đụng tới file gốc.','mute remove audio video'],
['extract-audio','Tách âm thanh từ video','Video & âm thanh','Tải phần âm thanh của video thành một file riêng.','extract audio sound mp4 webm tách tiếng'],
['video-info','Xem thông tin video','Video & âm thanh','Xem độ phân giải, thời lượng và dung lượng video.','video info duration resolution'],
['word-count','Đếm từ và ký tự','Tiện ích hằng ngày','Đếm từ, ký tự và dòng, hỗ trợ tiếng Việt.','word counter character count text'],
['clean-text','Dọn văn bản','Tiện ích hằng ngày','Bỏ khoảng trắng thừa, xóa dòng trống hoặc dòng trùng.','text cleanup whitespace duplicate'],
['date-difference','Tính số ngày','Tiện ích hằng ngày','Tính số ngày giữa hai mốc, tránh sai lệch do múi giờ.','date calculator days lịch'],
['discount','Tính giá giảm','Tiện ích hằng ngày','Xem giá sau giảm và số tiền tiết kiệm.','discount sale calculator giá tiền'],
['split-bill','Chia hóa đơn','Tiện ích hằng ngày','Chia tiền theo người, tính thêm phí nếu có.','split bill calculator tiền tip'],
['unit-converter','Đổi đơn vị','Tiện ích hằng ngày','Đổi chiều dài, khối lượng, thể tích và nhiệt độ.','unit converter kg km miles celsius fahrenheit'],
];
const groups={'Hình ảnh':'hinh-anh','Video & âm thanh':'video','Tiện ích hằng ngày':'tien-ich'};
const field=(id,label,body)=>'<label for="'+id+'">'+label+'</label>'+body;
const num=(id,label,value,attrs='')=>field(id,label,'<input id="'+id+'" type="number" inputmode="decimal" value="'+value+'" '+attrs+'>');
const select=(id,label,opts)=>field(id,label,'<select id="'+id+'">'+opts.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select>');
const formats=[['image/png','PNG'],['image/jpeg','JPG'],['image/webp','WebP']];
const imageModes={
'compress-image':select('format','Định dạng xuất',[formats[2],formats[1]])+field('quality','Chất lượng: <output id="q">78%</output>','<input id="quality" type="range" min="10" max="100" value="78">'),
'resize-image':select('dimension','Kích thước cần đặt',[['width','Chiều rộng'],['height','Chiều cao']])+num('pixels','Số pixel','1200','min="1" max="8192" step="1"'),
'convert-image':select('format','Định dạng xuất',formats),
'crop-image':select('ratio','Tỷ lệ cắt giữa ảnh',[['1:1','1:1 · vuông'],['4:5','4:5 · bài đăng'],['16:9','16:9 · ngang'],['9:16','9:16 · dọc'],['custom','Tùy chọn']])+'<div id="custom" class="fields" hidden>'+num('ratio-w','Rộng','3','min="1" max="100" step="1"')+num('ratio-h','Cao','2','min="1" max="100" step="1"')+'</div>',
'rotate-image':select('rotation','Xoay',[['0','Không xoay'],['90','90° theo chiều kim đồng hồ'],['180','180°'],['270','90° ngược chiều kim đồng hồ']])+field('flip','Lật gương sau khi xoay','<select id="flip"><option value="none">Không lật</option><option value="x">Theo chiều ngang</option><option value="y">Theo chiều dọc</option></select>'),
'image-info':'',
};
const videoModes={
'video-frame':num('at','Thời điểm chụp (giây)','0','min="0" step="0.01"')+'<button type="button" id="use-current">Dùng thời điểm đang xem</button>',
'trim-video':'<div class="fields">'+num('start','Bắt đầu (giây)','0','min="0" step="0.01"')+num('end','Kết thúc (giây)','','min="0" step="0.01"')+'</div><div class="actions"><button id="mark-start">Đặt đầu theo khung đang xem</button><button id="mark-end">Đặt cuối theo khung đang xem</button></div>',
'mute-video':'','extract-audio':'','video-info':'',
};
const text=field('data','Văn bản','<textarea id="data" placeholder="Dán văn bản vào đây" maxlength="200000"></textarea>');
const quickModes={
'word-count':text,
'clean-text':text+select('mode','Cách dọn',[['spaces','Bỏ khoảng trắng thừa từng dòng'],['blank','Xóa dòng trống'],['unique','Xóa dòng trùng (giữ lần xuất hiện đầu tiên)']]),
'date-difference':'<div class="fields">'+field('from','Ngày bắt đầu','<input id="from" type="date">')+field('to','Ngày kết thúc','<input id="to" type="date">')+'</div>',
'discount':num('price','Giá gốc (đồng)','250000','min="0" max="1000000000000" step="1"')+num('percent','Mức giảm (%)','20','min="0" max="100" step="0.01"'),
'split-bill':num('total','Tổng hóa đơn (đồng)','300000','min="0" max="1000000000000" step="1"')+'<div class="fields">'+num('people','Số người','3','min="1" max="10000" step="1"')+num('fee','Phí thêm (%)','0','min="0" max="100" step="0.01"')+'</div>',
'unit-converter':select('family','Nhóm đơn vị',[['length','Chiều dài'],['mass','Khối lượng'],['volume','Thể tích'],['temperature','Nhiệt độ']])+num('amount','Giá trị','1','step="any"')+'<div class="fields">'+field('unit-from','Từ','<select id="unit-from"></select>')+field('unit-to','Sang','<select id="unit-to"></select>')+'</div>',
};
const info={
'compress-image':'PNG được xuất lại dưới dạng ảnh tĩnh. Nếu file mới lớn hơn bản gốc, hãy giữ bản gốc hoặc giảm chất lượng.',
'convert-image':'JPG chuyển phần trong suốt sang nền trắng; PNG/WebP có thể giữ trong suốt. Ảnh động chỉ lấy một khung hình.',
'crop-image':'Vùng cắt luôn ở giữa; xem trước kết quả rồi mới tải.',
'resize-image':'Nhập chiều rộng hoặc chiều cao; cạnh kia tự đổi theo tỷ lệ gốc. Kết quả xuất PNG.',
'rotate-image':'Kết quả xuất PNG. Lật ngang hoặc dọc tính theo ảnh sau khi xoay.',
'image-info':'Kích thước hiển thị theo hướng ảnh mà trình duyệt đã đọc.',
'video-frame':'Chọn thời gian trong khoảng phát được. Trình duyệt phải đọc được codec của video.',
'trim-video':'Xuất lại theo tốc độ phát, tối đa 90 giây mỗi lần. Giữ tab mở. Định dạng lưu tùy trình duyệt, thường là WebM; có thể giảm độ phân giải để nhẹ hơn.',
'mute-video':'Tối đa 90 giây mỗi lần. Video được mã hóa lại và lưu theo định dạng trình duyệt hỗ trợ; không giữ nguyên file gốc.',
'extract-audio':'Tối đa 90 giây mỗi lần. Xuất WebM, Ogg hoặc M4A tùy trình duyệt, không phải MP3. Nếu video không có tiếng, kết quả có thể là im lặng.',
'video-info':'Chỉ hiển thị thông tin trình duyệt đọc được; không phân tích bitrate hay codec.',
'word-count':'Từ được tính theo cụm ngăn bằng khoảng trắng, không tách từ ghép tiếng Việt.',
'date-difference':'Không tính ngày bắt đầu vào hiệu số ngày; ngày kết thúc phải bằng hoặc sau ngày bắt đầu.',
'split-bill':'Tiền lẻ được phân bổ thêm 1đ cho một số người để cộng đúng tổng.',
};
function render(card,{shell,tiles,write}) {
  const [id,title,group,desc]=card, image=id in imageModes, video=id in videoModes, quick=!image&&!video;
  const inspect=id.endsWith('-info'), kind=image?'image':video?'video':'quick';
  const guide=info[id] ? '<p class="note">'+info[id]+'</p>':'';
  const upload=quick?'':field('file',image?'Chọn ảnh':'Chọn video','<input id="file" type="file" accept="'+(image?'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp':'video/*')+'">')+'<p class="note">'+(image?'PNG, JPG, WebP, GIF, AVIF, BMP · tối đa 30 MB, 24 MP.':'Video tương thích trình duyệt · tối đa 250 MB.')+'</p>';
  const inputs=(image?imageModes:video?videoModes:quickModes)[id];
  const result=quick?'<pre id="result" tabindex="0" class="readout" hidden></pre>':'<p id="details" class="note" hidden></p>'+(image?'<img id="preview" alt="Ảnh xem trước" hidden>':'<video id="player" controls playsinline preload="metadata" hidden></video><img id="preview" alt="Khung hình đã chụp" hidden><video id="video-output" controls playsinline hidden></video><audio id="audio-output" controls hidden></audio>');
  const progress=video&&!inspect&&id!=='video-frame'?'<progress id="progress" max="1" value="0" aria-label="Tiến độ xuất file" hidden></progress>':'';
  write(id,shell(title,desc,`<section lang="vi" data-tool="${id}"><a href="/#${groups[group]}">← ${group}</a><h1>${title}</h1><p>${desc}</p><span class="badge">Xử lý trên thiết bị · Không tải file lên</span><div class="workspace toolspace">
  <section class="panel" aria-label="Thiết lập">${upload}${inputs}${inspect?'':'<div class="actions"><button class="primary" id="run" '+(quick?'':'disabled')+'>'+(quick?'Tính kết quả':id==='video-frame'?'Chụp khung hình':'Xử lý file')+'</button><button id="cancel" hidden>Hủy</button></div>'}${guide}</section>
  <section class="panel media-result" aria-label="Kết quả"><h2>Kết quả</h2>${result}${progress}<p id="message" role="status" class="status" aria-live="polite">${quick?'Nhập dữ liệu để bắt đầu.':'Chọn file để bắt đầu.'}</p><div class="actions">${quick?'<button id="copy-result" disabled>Sao chép</button>':inspect?'':'<a id="save" class="btn primary" download hidden>Tải file kết quả</a>'}</div></section></div>
  <h2>Công cụ cùng nhóm</h2><div class="grid">${tiles(cards.filter(c=>c[2]===group&&c[0]!==id).slice(0,4))}</div></section>`,`<script type="module" src="/assets/${kind}.mjs"></script>`, "vi"));
}
module.exports={cards,groups,render};
