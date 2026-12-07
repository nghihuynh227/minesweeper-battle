"use strict";

const $ = selector => document.querySelector(selector);
const canvas = $("#board");
const ctx = canvas.getContext("2d");
const dialog = $("#room-dialog");
const info = {
  pong: { title: "Neon Rally", controls: "W / S hoặc ↑ / ↓ để đỡ bóng · Đón bằng mép vợt để đổi góc · Chạm 7 điểm trước để thắng" },
  snake: { title: "Grid Clash", controls: "WASD / phím mũi tên · Ô vàng +3 điểm · Ai đạt 12 điểm trước hoặc trụ lâu hơn thắng" },
  meteor: { title: "Starfall", controls: "WASD / phím mũi tên di chuyển · Space bắn" }
};
const variants = {
  pong: {id:"ricochet", title:"Cổng bật bóng", tip:"Đánh bóng qua cổng sau khi chạm thành để lấy 2 điểm. Ghi bàn vẫn được 1 điểm."},
  snake: {id:"territory", title:"Chiếm trạm", tip:"Chiếm 3 trạm giữa sân. Trạm đang giữ cho điểm mỗi 2 giây; chạm 25 điểm, dẫn sau 90 giây hoặc sống lâu hơn để thắng."},
  meteor: {id:"expedition", title:"Viễn chinh", tip:"Một tàu giữ vòng quét và ngừng bắn; tàu kia phá lõi hộ vệ. Hạ Hộ vệ rồi rút lui cùng nhau."}
};
const modeInput = $("#game-mode");
const allowedRoom = /^[A-F0-9]{6}$/;
const params = new URLSearchParams(location.search);
const keys = new Set();
const nameInput = $("#name");
const codeInput = $("#code");
const roomStorageKey = "playgrid-arcade-room";
const tidebreakOrigin = "https://metal-slug-3-render.onrender.com";
const shareButton = $("#share");
let opener;
try { nameInput.value = localStorage.getItem("playgrid-display-name") || ""; } catch {}
let game, room, token, seat, state;
let playing = false;
let busy = false;
let action = "create";
let filter = "all";
let retryDelay = 0;
let rematchPending = false;
let touchModeReady = false;

const filters = [...document.querySelectorAll("[data-filter]")];
const cards = [...document.querySelectorAll(".game-card")];

function normalize(text) {
  return text.toLowerCase().replaceAll("đ", "d").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function renderCatalog() {
  const query = normalize($("#game-search").value.trim());
  let count = 0;
  for (const card of cards) {
    const text = normalize(card.textContent);
    card.hidden = (filter !== "all" && !card.dataset.category.split(" ").includes(filter)) || !text.includes(query);
    if (!card.hidden) count += 1;
  }
  $("#game-count").textContent = count + " trò chơi";
  $("#empty-games").hidden = count > 0;
}

$("#game-search").addEventListener("input", renderCatalog);
for (const button of filters) {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    filters.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    renderCatalog();
  });
}

function parseInvite(value) {
  const typed = value.trim();
  const code = typed.toUpperCase();
  if (allowedRoom.test(code)) return { code };
  if (/^[a-f0-9]{10}$/i.test(typed)) return { href: "/tank?room=" + typed.toLowerCase() };
  if (/^[a-f0-9]{12}$/i.test(typed)) return { href: tidebreakOrigin + "/?room=" + typed.toLowerCase() };
  try {
    const url = new URL(typed, location.origin);
    const roomCode = url.searchParams.get("room") || "";
    if (url.origin === tidebreakOrigin && url.pathname === "/" && /^[a-f0-9]{12}$/i.test(roomCode)) {
      return { href: tidebreakOrigin + "/?room=" + roomCode.toLowerCase() };
    }
    if (url.origin !== location.origin) return null;
    if (["/", "/arcade", "/arcade/"].includes(url.pathname) && allowedRoom.test(roomCode.toUpperCase())) {
      return { code: roomCode.toUpperCase() };
    }
    const path = url.pathname === "/" ? "/minesweeper" : url.pathname;
    if (["/minesweeper", "/crownward-siege", "/song-thanh"].includes(path) && /^[a-f0-9]{8}$/i.test(roomCode)) {
      return { href: path + "?room=" + roomCode.toLowerCase() };
    }
    if (path === "/tank" && /^[a-f0-9]{10}$/i.test(roomCode)) {
      const query = new URLSearchParams({ room: roomCode.toLowerCase() });
      if (url.searchParams.get("quick") === "1") query.set("quick", "1");
      return { href: path + "?" + query };
    }
  } catch {}
  return null;
}

function readSavedRoom(code) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(roomStorageKey));
    return saved?.code === code ? saved.token : null;
  } catch { return null; }
}

function setSavedRoom(value) {
  try {
    if (value) sessionStorage.setItem(roomStorageKey, JSON.stringify(value));
    else sessionStorage.removeItem(roomStorageKey);
  } catch {}
}

modeInput.onchange = () => {
  text("#mode-help",modeInput.value==="classic" ? "Luật chơi gốc." : (variants[game]?.tip??""));
};
function openRoom(mode, value = "", variantId = "classic") {
  if (dialog.open) return;
  opener = document.activeElement?.matches("button, a") ? document.activeElement : $("#open-join");
  action = mode;
  const joining = mode === "join";
  if (!joining) {
    game = value;
    const variant=variants[game];
    modeInput.replaceChildren(new Option("Cổ điển","classic"),new Option(variant.title,variant.id));
    if (variant?.id === variantId) modeInput.value = variantId;
    modeInput.onchange();
  }
  $("#mode-fields").hidden = joining;
  modeInput.disabled = joining;
  $("#room-title").textContent = joining ? "Vào phòng" : info[game].title;
  $("#room-intro").textContent = joining
    ? (value ? "Bạn có lời mời chơi. Nhập tên rồi vào phòng." : "Dán link mời của game hoặc nhập mã phòng arcade. Với Minesweeper và Crownward Siege, dùng link đầy đủ.")
    : "Tạo phòng cho 2 người. Bạn sẽ nhận được link mời.";
  $("#join-fields").hidden = !joining;
  codeInput.value = joining ? value : "";
  codeInput.removeAttribute("aria-invalid");
  $("#submit-room").textContent = joining ? "Vào phòng" : "Tạo phòng mới";
  $("#notice").textContent = "";
  dialog.showModal();
  (joining && !value ? codeInput : nameInput).focus();
}

document.querySelectorAll("button[data-game]").forEach(button => {
  button.addEventListener("click", () => openRoom("create", button.dataset.game));
});
$("#featured-game").addEventListener("click", () => openRoom("create", "meteor", "expedition"));
for (const selector of ["#open-join", "#hero-join"]) {
  $(selector).addEventListener("click", () => openRoom("join"));
}
$("#close-dialog").addEventListener("click", () => { if (!busy) dialog.close(); });
dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
dialog.addEventListener("close", () => {
  if ($("#match").hidden) opener?.focus();
});
codeInput.addEventListener("input", () => {
  codeInput.removeAttribute("aria-invalid");
  if ($("#notice").dataset.tone === "error") text("#notice", "");
});

async function api(action, data = {}) {
  const response = await fetch("/arcade-api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
    signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.error || "Máy chủ không phản hồi"), { status: response.status });
  return payload;
}

$("#room-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  const joining = action === "join";
  const invite = joining ? parseInvite(codeInput.value) : null;
  if (joining && !invite) {
    codeInput.setAttribute("aria-invalid", "true");
    $("#notice").dataset.tone = "error";
    text("#notice", "Kiểm tra lại link mời hoặc mã phòng.");
    codeInput.focus();
    return;
  }
  if (invite?.href) {
    location.assign(invite.href);
    return;
  }
  busy = true;
  $("#submit-room").disabled = true;
  $("#close-dialog").disabled = true;
  $("#notice").dataset.tone = "normal";
  text("#notice", "Đang kết nối…");
  try {
    const name = nameInput.value.trim();
    const savedToken = joining && readSavedRoom(invite.code);
    const data = savedToken
      ? await api("sync", { code: invite.code, token: savedToken, input: {} })
      : await api(action, joining ? { code: invite.code, name: name || "Player" } : { game, mode: modeInput.value, name: name || "Player" });
    try { localStorage.setItem("playgrid-display-name", name); } catch {}
    enter(data);
  } catch (error) {
    if (joining && error.status === 400 && readSavedRoom(invite.code)) setSavedRoom(null);
    $("#notice").dataset.tone = "error";
    text("#notice", error.status ? error.message : "Chưa kết nối được. Kiểm tra mạng rồi thử lại.");
  } finally {
    busy = false;
    $("#submit-room").disabled = false;
    $("#close-dialog").disabled = false;
  }
});

function enter(data) {
  state = data.state;
  room = state.code;
  seat = state.seat;
  game = state.game;
  token = data.token;
  setSavedRoom({ code: room, token });
  playing = false;
  $("#title").textContent = info[game].title;
  const variant=state.mode&&state.mode!=="classic"?variants[game]:null;
  $("#controls").textContent = variant ? (game==="meteor"?"WASD / phím mũi tên di chuyển · Space bắn":info[game].controls.split(" · ")[0])+" · "+variant.tip : info[game].controls;
  text("#room-mode",variant ? "Chế độ: "+variant.title : "Chế độ: Cổ điển");
  $("#room").textContent = room;
  $("#link").value = new URL("/arcade?room=" + room, location.origin).href;
  shareButton.hidden = typeof navigator.share !== "function";
  if (dialog.open) dialog.close();
  $("#lobby-content").hidden = true;
  $("#open-join").hidden = true;
  $("#match").hidden = false;
  history.replaceState(null, "", "/arcade?room=" + room);
  updateRoom();
  $("#title").focus();
  sync();
}

function updateRoom() {
  const players = state.players;
  playing = players.length === 2 && !state.ended;
  text("#match-status", state.ended ? "VÁN " + state.round + " KẾT THÚC" : playing ? "ĐANG CHƠI · VÁN " + state.round : "ĐANG CHỜ");
  for (const [i, selector] of ["#player-one", "#player-two"].entries()) {
    const player = players[i];
    text(selector + " .seat-name", player ? player.name + (i === seat ? " (Bạn)" : "") : "Còn trống");
    $(selector).classList.toggle("empty-seat", !player);
  }
  const accepted = !!players[seat]?.rematch;
  const requested = !!players[1-seat]?.rematch;
  const rematch = $("#rematch");
  rematch.disabled = rematchPending || accepted;
  text("#rematch", accepted ? "Đang chờ bạn chơi…" : requested ? "Đồng ý đấu lại" : "Đấu lại");
  text("#room-help", state.ended ? (requested && !accepted ? "Bạn chơi đã chọn đấu lại." : "Đấu lại ngay trong phòng này.") : players.length === 1
    ? "Gửi link mời cho bạn. Trận tự bắt đầu khi đủ 2 người."
    : "Đã đủ 2 người.");
  $("#invite").hidden = players.length > 1;
  $("#screen").hidden = !state.state;
  $("#controls").hidden = !playing;
  $("#touchpad").hidden = !playing;
  if (playing && !touchModeReady) {
    document.querySelectorAll(".touchpad button").forEach(button => {
      button.hidden = (game === "pong" && !["ArrowUp","ArrowDown"].includes(button.dataset.key))
        || (game === "snake" && button.dataset.key==="Space");
    });
    touchModeReady = true;
  }
  $("#result").hidden = !state.ended;
  if (state.ended) {
    text("#result-message", game === "meteor" ? (state.state?.mission ? (state.state.mission.phase === "won" ? (state.state.mission.loot ? "Thoát hiểm cùng kiện hàng! " : "Cả hai tàu đã thoát hiểm! ") : "Nhiệm vụ thất bại. ") + "Điểm đội: " + state.state.score : "Điểm của đội: " + (state.state?.score ?? 0))
      : state.winner === seat ? "Bạn thắng!" : state.winner === -1 ? "Hòa" : "Bạn thua");
  }
  updateMissionPanel();
  if (state.state) render();
}

function text(selector, value) {
  const element = $(selector);
  if (element.textContent !== value) element.textContent = value;
}

$("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("#link").value);
    text("#match-feedback", "Đã sao chép link mời.");
  } catch {
    $("#link").focus();
    $("#link").select();
    text("#match-feedback", "Link đã được chọn. Bạn có thể sao chép thủ công.");
  }
};

shareButton.onclick = async () => {
  try {
    await navigator.share({ title: "Phòng " + info[game].title + " trên PlayGrid", url: $("#link").value });
  } catch (error) {
    if (error.name !== "AbortError") text("#match-feedback", "Chia sẻ chưa thành công. Dùng nút Sao chép link.");
  }
};

function applyRoom(next) {
  if (!next || !Object.hasOwn(next, "state") || next.rev < state.rev) return;
  if (next.round !== state.round) {
    keys.clear();
    if (document.activeElement === $("#rematch")) $("#title").focus();
  }
  state = next;
  updateRoom();
}

$("#rematch").onclick = async () => {
  if (!token || !state.ended || rematchPending) return;
  rematchPending = true;
  $("#rematch").disabled = true;
  text("#match-feedback", "");
  try {
    const data = await api("rematch", { code: room, token, round: state.round });
    if (token) applyRoom(data.state);
  } catch {
    text("#match-feedback", "Chưa gửi được yêu cầu đấu lại. Thử lại nhé.");
  } finally {
    rematchPending = false;
    if (token) updateRoom();
  }
};

$("#leave").onclick = async () => {
  const leavingToken = token;
  token = "";
  setSavedRoom(null);
  $("#leave").disabled = true;
  try { if (leavingToken) await api("leave", { code: room, token: leavingToken }); }
  catch {}
  location.href = "/#games";
};

const snakeKeys={KeyW:"U",ArrowUp:"U",KeyS:"D",ArrowDown:"D",KeyA:"L",ArrowLeft:"L",KeyD:"R",ArrowRight:"R"};
let snakeBoardKey,snakeSequence=0,snakeTurns=[];
function syncSnakeTurnBuffer(){
  const key=state?.state?.turnKey;
  if(key!==snakeBoardKey){snakeBoardKey=key;snakeSequence=0;snakeTurns=[]}
}
function rememberSnakeTurn(key){
  if(game!=="snake"||!playing||!Object.hasOwn(snakeKeys,key))return;
  syncSnakeTurnBuffer();
  if(!snakeBoardKey)return;
  snakeTurns.push([++snakeSequence,snakeKeys[key]]);
  if(snakeTurns.length>4)snakeTurns.shift();
}

window.addEventListener("keydown", event => {
  if (!playing || event.target.closest?.("button, input, a")) return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if(!event.repeat)rememberSnakeTurn(event.code);
  keys.add(event.code);
});
window.addEventListener("keyup", event => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());
document.querySelectorAll(".touchpad button").forEach(button => {
  const key = button.dataset.key;
  button.hidden = false;
  button.addEventListener("pointerdown", event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    rememberSnakeTurn(key);
    keys.add(key);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, () => keys.delete(key));
  }
});

function getInput() {
  if(game==="snake"){
    syncSnakeTurnBuffer();
    return {turnKey:snakeBoardKey,turns:snakeTurns};
  }
  const up = keys.has("KeyW") || keys.has("ArrowUp");
  const down = keys.has("KeyS") || keys.has("ArrowDown");
  const left = keys.has("KeyA") || keys.has("ArrowLeft");
  const right = keys.has("KeyD") || keys.has("ArrowRight");
  const dir = up ? "U" : down ? "D" : left ? "L" : right ? "R" : null;
  return { up, down, left, right, dir, fire: keys.has("Space") || keys.has("Enter") };
}

async function sync() {
  if (!token) return;
  try {
    const data = await api("sync", { code: room, token, input: getInput(), round: state?.round, rev: state?.rev });
    if (!token) return;
    if (retryDelay) text("#match-feedback", "");
    retryDelay = 0;
    applyRoom(data.state);
  } catch (error) {
    if (!token) return;
    if (error.status === 400) {
      token = "";
      setSavedRoom(null);
      playing = false;
      keys.clear();
      $("#invite").hidden = true;
      $("#screen").hidden = true;
      $("#controls").hidden = true;
      $("#touchpad").hidden = true;
      text("#match-status", "PHÒNG ĐÃ ĐÓNG");
      text("#room-help", "Rời phòng để quay về sảnh.");
      text("#match-feedback", "");
      return;
    }
    retryDelay = Math.min(6000, (retryDelay || 500) * 2);
    text("#match-feedback", "Mất kết nối. Đang thử lại…");
  }
  setTimeout(sync, retryDelay || (playing ? 40 : state.ended ? 1500 : 420));
}

function buildBackdrop(ctx, game, s){let g=ctx.createLinearGradient(0,0,0,540);g.addColorStop(0,["#092633","#24204e","#4a2028"][s.map?.id ?? 0] ?? "#092633");g.addColorStop(.58,"#0a1a27");g.addColorStop(1,"#101520");ctx.fillStyle=g;ctx.fillRect(0,0,960,540);const floor=ctx.createLinearGradient(0,80,0,540);floor.addColorStop(0,"#103943");floor.addColorStop(1,"#0a1921");ctx.beginPath();ctx.moveTo(160,55);ctx.lineTo(800,55);ctx.lineTo(952,530);ctx.lineTo(8,530);ctx.closePath();ctx.fillStyle=floor;ctx.fill();ctx.strokeStyle="#41e6d355";ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle="#41e6d320";ctx.lineWidth=1;for(let i=0;i<=12;i++){let x=480+(i-6)*76;ctx.beginPath();ctx.moveTo(480+(x-480)*.12,55);ctx.lineTo(x,530);ctx.stroke()}for(let i=1;i<=9;i++){let t=i/9,y=55+475*t*t,w=320+150*t;ctx.beginPath();ctx.moveTo(480-w,y);ctx.lineTo(480+w,y);ctx.stroke()}for(let i=0;i<35;i++){let x=(i*157+43)%960,y=(i*97+21)%240;ctx.fillStyle=i%2?"#c4fff326":"#fddc9e25";ctx.fillRect(x,y,2,2)}
  if(game==="snake"){
    const cw=960/s.grid.w,ch=540/s.grid.h;
    ctx.strokeStyle="#9af9ed1a";ctx.lineWidth=1;ctx.beginPath();
    for(let x=0;x<=s.grid.w;x++){ctx.moveTo(x*cw,0);ctx.lineTo(x*cw,540)}
    for(let y=0;y<=s.grid.h;y++){ctx.moveTo(0,y*ch);ctx.lineTo(960,y*ch)}
    ctx.stroke();
    for(const p of s.walls??[]){
      const x=p.x*cw+2,y=p.y*ch+2;
      ctx.fillStyle="#172737";ctx.fillRect(x,y,cw-4,ch-4);
      ctx.strokeStyle="#79aeba";ctx.strokeRect(x+.5,y+.5,cw-5,ch-5);
      ctx.fillStyle="#9ce1cf66";ctx.fillRect(x+3,y+3,cw-10,2);
    }
  }
  if(game==="pong"){
    const [top,bottom]=s.map?.race??[0,540];
    ctx.fillStyle="#031018c9";
    ctx.fillRect(0,0,960,top);ctx.fillRect(0,bottom,960,540-bottom);
    ctx.setLineDash([9,13]);ctx.strokeStyle="#d4f8ff4d";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(480,top);ctx.lineTo(480,bottom);ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle="#86eacf88";ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(0,top+1);ctx.lineTo(960,top+1);
    ctx.moveTo(0,bottom-1);ctx.lineTo(960,bottom-1);ctx.stroke();
  }
}
let backdrop, backdropKey;
function renderBack(s){
  const key=game+":"+(s.map?.id??0);
  if(key!==backdropKey){
    backdrop=document.createElement("canvas");
    backdrop.width=960;backdrop.height=540;
    buildBackdrop(backdrop.getContext("2d"),game,s);
    backdropKey=key;
  }
  ctx.drawImage(backdrop,0,0);
}

function label(t,x,y,size=24,color="#eff5ff"){ctx.fillStyle=color;ctx.font="600 "+size+"px monospace";ctx.textAlign="center";ctx.fillText(t,x,y)}
function voxel(x,y,w,h,top,front,side,d=5){ctx.fillStyle=side;ctx.fillRect(x+w-d,y+d,d,h-d);ctx.fillStyle=front;ctx.fillRect(x,y+d,w-d,h-d);ctx.fillStyle=top;ctx.beginPath();ctx.moveTo(x,y+d);ctx.lineTo(x+d,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-d,y+d);ctx.closePath();ctx.fill();ctx.fillStyle="#ffffff55";ctx.fillRect(x+d,y+d,Math.max(1,w-2*d),2)}
function drawPong(s){if(s.gate)drawPongGate(s.gate);ctx.save();const half=s.map?.half??56;for(let i=0;i<2;i++){let x=i?922:25,y=s.paddles[i]-half,c=i?"#ff916f":"#69f4d5";ctx.shadowBlur=17;ctx.shadowColor=c;let grad=ctx.createLinearGradient(x,y,x+18,y);grad.addColorStop(0,"#f3ffff");grad.addColorStop(.2,c);grad.addColorStop(1,i?"#ab3e67":"#258d9c");ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,16,half*2,8);ctx.fill()}ctx.shadowBlur=24;ctx.shadowColor="#f4fff6";let ball=ctx.createRadialGradient(s.ball.x-3,s.ball.y-4,1,s.ball.x,s.ball.y,13);ball.addColorStop(0,"#ffffff");ball.addColorStop(.45,"#effff4");ball.addColorStop(1,"#7ce9d1");ctx.fillStyle=ball;ctx.beginPath();ctx.arc(s.ball.x,s.ball.y,11,0,Math.PI*2);ctx.fill();ctx.restore();label(s.score[0],420,78,42,"#8fffe0");label(s.score[1],540,78,42,"#ffad8c");if(s.rally>1)label("RALLY × "+s.rally,480,460,22,"#fff0a9");if(s.serve>0){ctx.fillStyle="#0e2136e8";ctx.fillRect(365,180,230,49);label("GIAO BÓNG "+(s.aim===0?"←":"→"),480,211,21,"#ffda91")}}
function drawPongGate(g){
  const color=g.hit?(g.last===0?"#72f4cc":"#ff9e7a"):"#f2cf6c";
  ctx.fillStyle=g.hit?"#223047b0":"#413817d9";ctx.fillRect(463,g.y-g.half,34,g.half*2);
  ctx.strokeStyle=color;ctx.lineWidth=2;ctx.strokeRect(463,g.y-g.half,34,g.half*2);
  label("+2",480,g.y+5,16,color);
  label(g.hit?"ĐÃ ĂN ĐIỂM":g.banks&&g.striker!==null?"CỔNG ĐANG MỞ":"BẬT THÀNH RỒI QUA CỔNG",480,505,15,color);
}
function drawSnake(s){
  const cw=960/s.grid.w,ch=540/s.grid.h;
  if(s.territory){
    for(const p of s.territory.pads){
      const c=p.owner===0?"#7cf4d4":p.owner===1?"#ff9b77":"#ffdf78";
      const x=p.x*cw+1,y=p.y*ch+2,w=cw*2-2,h=ch-4;
      ctx.globalAlpha=.28;ctx.fillStyle=c;ctx.fillRect(x,y,w,h);
      ctx.globalAlpha=1;ctx.strokeStyle=c;ctx.lineWidth=2;ctx.strokeRect(x,y,w,h);
    }
    label("CÒN "+Math.max(0,Math.ceil((s.territory.until-s.tick)/30))+"s",480,513,16,"#ffdf78");
  }
  if(s.food){
    const fx=(s.food.x+.5)*cw,fy=(s.food.y+.5)*ch,r=Math.min(cw,ch)*.28;
    ctx.fillStyle="#522532";ctx.beginPath();ctx.arc(fx,fy,r+3,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#ffb08d";ctx.beginPath();ctx.arc(fx,fy,r,0,Math.PI*2);ctx.fill();
  }
  if(s.bonus){
    const [a,b]=s.bonus.cells;
    const x=a.x*cw+1,y=a.y*ch+2,w=(b.x-a.x+1)*cw-2,h=ch-4;
    ctx.fillStyle="#49351a";ctx.fillRect(x,y,w,h);
    ctx.strokeStyle="#ffdf78";ctx.lineWidth=2;ctx.strokeRect(x+1,y+1,w-2,h-2);
    label("+3",x+w/2,y+h/2+4,12,"#fff2a5");
    ctx.fillStyle="#ffb63e";ctx.fillRect(x+2,y+h-3,(w-4)*(s.bonus.until-s.tick)/108,2);
  }
  const eyes={U:[[.33,.33],[.67,.33]],D:[[.33,.67],[.67,.67]],L:[[.33,.33],[.33,.67]],R:[[.67,.33],[.67,.67]]};
  for(let i=0;i<2;i++){
    const sn=s.snakes[i],c=i?"#ff9b77":"#7cf4d4";
    ctx.save();ctx.globalAlpha=sn.alive?1:.35;
    sn.body.forEach((p,j)=>{
      const x=p.x*cw+1.5,y=p.y*ch+1.5,w=cw-3,h=ch-3;
      ctx.fillStyle=j===0?"#f5fff0":c;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(8,w*.28));ctx.fill();
      if(j===0)for(const [dx,dy] of eyes[sn.dir]??eyes.R){ctx.fillStyle="#10222a";ctx.fillRect(x+w*dx-2,y+h*dy-2,4,4)}
    });ctx.restore();
  }
  ctx.fillStyle="#09151edb";ctx.fillRect(18,12,100,30);ctx.fillRect(842,12,100,30);
  label("P1 "+s.score[0]+"/"+(s.goal??12),68,33,16,"#8fffe0");
  label("P2 "+s.score[1]+"/"+(s.goal??12),892,33,16,"#ffad8c");
}
function updateMissionPanel() {
  const onboarding = $("#expedition-onboarding");
  const briefing = $("#mission-brief");
  if (!onboarding && !briefing) return;
  const expedition = game === "meteor" && state.mode === "expedition";
  const mission = expedition ? state.state?.mission : null;
  if (onboarding) onboarding.hidden = !expedition || !!mission;
  if (!briefing) return;
  briefing.hidden = !mission;
  if (!mission) return;
  const b = mission.beacon;
  const name = i => "P" + (i + 1);
  let status, role;
  if (mission.phase === "approach" && b) {
    if (b.status === "won") {
      status = name(b.scanner) + " mở lõi · " + name(1-b.scanner) + " phá giáp · Hộ vệ mất 4 HP";
      role = "Phối hợp thành công! +35 điểm cho cả đội.";
    } else if (b.scanner === null) {
      status = "Dụ hộ vệ · Cả hai đều có thể vào vòng quét";
      role = "Chọn một vai: vào vòng quét và ngừng bắn, hoặc chờ đồng đội mở lõi.";
    } else if (b.status === "open") {
      status = name(b.scanner) + " đã mở lõi · Chờ " + name(1-b.scanner) + " bắn";
      role = seat === b.scanner ? "Bạn đang nhử. Giữ vòng, không bắn." : "Bạn là xạ thủ. Bắn lõi sáng ở làn đối diện.";
    } else {
      status = name(b.scanner) + " đang nhử hộ vệ";
      role = seat === b.scanner ? "Bạn đang nhử. Đứng trong vòng và ngừng bắn để mở lõi." : "Bạn là xạ thủ. Sang làn đối diện và chờ lõi sáng.";
    }
  } else if (mission.phase === "warden") {
    status = b?.status === "won" ? "Hộ vệ đã mất 4 HP nhờ phối hợp" : "Hộ vệ xuất hiện";
    role = "Né loạt đạn; tấn công khi lõi sáng.";
  } else if (mission.phase === "extract") {
    status = "Đã hạ Hộ vệ";
    role = "Cả hai tàu giữ cùng một cổng để rút lui.";
  } else {
    status = mission.phase === "won" ? "Đã rút lui" : "Nhiệm vụ thất bại";
    role = "Bấm Đấu lại để chơi tiếp trong phòng này.";
  }
  text("#mission-status",status);
  text("#mission-role",role);
}

function drawBeacon(s) {
  const b = s.mission.beacon;
  if (!b || b.status === "won" || b.status === "missed") return;
  const on = b.status === "open";
  const target = b.target;
  ctx.save();
  for (const [i,pad] of b.pads.entries()) {
    const active = b.scanner !== null && b.pad === i;
    if (b.scanner !== null && !active) continue;
    const {x,y,r} = pad;
    ctx.fillStyle = "#113e42a0";ctx.strokeStyle = active ? "#ffe3a0" : "#7ceac8";ctx.lineWidth = active ? 4 : 2;
    ctx.setLineDash(active ? [] : [6,4]);
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.setLineDash([]);
    if (active) {
      ctx.beginPath();ctx.arc(x,y,r-6,-Math.PI/2,-Math.PI/2+Math.PI*2*b.charge/36);ctx.stroke();
    }
    label(active ? "P"+(b.scanner+1)+" ĐANG NHỬ" : "VÒNG QUÉT",x,y+r+20,14,"#d4ffe8");
  }
  if (target) {
    const{x,y,r}=target;
    const lure = b.pads[b.pad];
    ctx.strokeStyle = on ? "#fff0a48d" : "#8ab4e14f";
    ctx.lineWidth = 2;ctx.setLineDash([8,7]);
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(lure.x,lure.y);ctx.stroke();ctx.setLineDash([]);
    // Flank line and exposed cross distinguish the weak point by shape as well as color.
    ctx.strokeStyle = on ? "#fff0a4" : "#9badd0";
    ctx.fillStyle = on ? "#4e3655" : "#203551";
    ctx.lineWidth = 3;ctx.translate(x,y);
    ctx.beginPath();ctx.moveTo(-r-16,-4);ctx.lineTo(-r,-r+7);ctx.lineTo(r,-r+7);
    ctx.lineTo(r+16,-4);ctx.lineTo(r,21);ctx.lineTo(-r,21);ctx.closePath();ctx.fill();ctx.stroke();
    if (on) {
      ctx.fillStyle = "#fff8c4";ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(-19,0);ctx.lineTo(19,0);ctx.moveTo(0,-19);ctx.lineTo(0,19);ctx.stroke();
    } else {
      ctx.strokeRect(-6,-2,12,11);ctx.beginPath();ctx.arc(0,-2,4,Math.PI,0);ctx.stroke();
    }
    if (b.blockedAt && s.tick - b.blockedAt < 10) label("LỆCH VAI",0,51,13,"#ffcbaa");
    label(on ? "P"+(2-b.scanner)+" BẮN LÕI" : "LÕI ĐÃ KHÓA",0,-36,15,on?"#fff8c4":"#b9d5ff");
  }
  ctx.restore();
}

function drawMeteor(s){
  if(s.mission?.phase==="approach")drawBeacon(s);
  if(s.mission)drawExpedition(s.mission);
  if(s.formation){
    const [lead,wing]=s.players;
    ctx.save();ctx.strokeStyle=s.linkFlash?"#fff3ab":"#75e6dd88";ctx.lineWidth=s.linkFlash?4:1.8;
    if(!s.linkFlash)ctx.setLineDash([4,6]);
    ctx.beginPath();ctx.moveTo(lead.x,lead.y);ctx.lineTo(wing.x,wing.y);ctx.stroke();ctx.restore();
  }
  for(let i=0;i<2;i++){let p=s.players[i],c=i?"#c9a5ff":"#7cf4d4";ctx.save();ctx.shadowBlur=10;ctx.shadowColor=c;
    if(s.shield&&Math.floor(s.shield/4)%2===0){
      ctx.strokeStyle="#88f7eb";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(p.x,p.y,25,0,Math.PI*2);ctx.stroke();
    }
    ctx.fillStyle="#ffb86b";ctx.beginPath();ctx.moveTo(p.x,p.y+9);ctx.lineTo(p.x-6,p.y+23);ctx.lineTo(p.x,p.y+18);ctx.lineTo(p.x+6,p.y+23);ctx.closePath();ctx.fill();ctx.fillStyle=i?"#9877d6":"#28a9a1";ctx.beginPath();ctx.moveTo(p.x-17,p.y+13);ctx.lineTo(p.x-9,p.y-5);ctx.lineTo(p.x,p.y-21);ctx.lineTo(p.x+9,p.y-5);ctx.lineTo(p.x+17,p.y+13);ctx.lineTo(p.x,p.y+7);ctx.closePath();ctx.fill();ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(p.x,p.y-21);ctx.lineTo(p.x+12,p.y+12);ctx.lineTo(p.x,p.y+7);ctx.lineTo(p.x-12,p.y+12);ctx.closePath();ctx.fill();ctx.fillStyle="#faffea";ctx.fillRect(p.x-2,p.y-10,4,11);ctx.restore()}for(let b of s.bullets){ctx.save();ctx.fillStyle=b.plasma?"#fff4bc":"#acfcf5";ctx.shadowBlur=b.plasma?12:0;ctx.shadowColor="#ffba51";ctx.fillRect(b.x-(b.plasma?6:2),b.y-7,b.plasma?12:4,b.plasma?20:13);ctx.restore()}for(let r of s.rocks){let pts=[];for(let j=0;j<9;j++){let a=j*Math.PI*2/9,rr=r.r*(.82+.18*Math.sin(j*17+r.x*.03));pts.push({x:r.x+Math.cos(a)*rr,y:r.y+Math.sin(a)*rr})}ctx.save();ctx.fillStyle="#6d5160";ctx.beginPath();ctx.moveTo(pts[0].x+4,pts[0].y+6);pts.slice(1).forEach(q=>ctx.lineTo(q.x+4,q.y+6));ctx.closePath();ctx.fill();let grad=ctx.createLinearGradient(r.x-r.r,r.y-r.r,r.x+r.r,r.y+r.r);grad.addColorStop(0,r.heavy?"#ff7c61":"#f3b887");grad.addColorStop(.45,"#b57a6c");grad.addColorStop(1,"#755469");ctx.fillStyle=grad;ctx.strokeStyle="#ffd5ad";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);pts.slice(1).forEach(q=>ctx.lineTo(q.x,q.y));ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()} 
  for(const kit of s.pickups??[]){
    ctx.save();ctx.translate(kit.x,kit.y);
    ctx.fillStyle="#164531";ctx.strokeStyle="#a9ffab";ctx.lineWidth=2;
    ctx.beginPath();ctx.roundRect(-13,-11,26,22,5);ctx.fill();ctx.stroke();
    ctx.fillStyle="#daffd6";ctx.fillRect(-7,-2,14,4);ctx.fillRect(-2,-7,4,14);ctx.restore();
  }
  label("ĐIỂM "+s.score,100,35,16,"#8fffe0");
  label("GIÁP "+s.lives+"/5",850,35,16,s.repairFlash?"#a9ffab":"#ffb18e");
  const m=s.mission;
  label(m?"NHIỆM VỤ · "+m.seconds+"s":"ĐỢT "+(s.wave??1),480,60,15,"#ffcca7");
  const guide=m?expeditionGuide(m):s.repairFlash?"ĐÃ NHẶT BỘ SỬA GIÁP":s.linkFlash?"PLASMA SONG TÀU!":s.formation?"ĐÃ LIÊN KẾT · CẢ HAI CÙNG BẮN":"BAY GẦN NHAU ĐỂ LIÊN KẾT";
  ctx.fillStyle="#071426d9";ctx.fillRect(246,514,468,23);
  label(guide,480,531,14,s.linkFlash?"#fff3ab":"#a5f6ec");
}
function expeditionGuide(m){
  if(m.phase==="approach")return m.beacon?.status==="won"?"ĐÃ PHÁ GIÁP · HỘ VỆ MẤT 4 HP":m.beacon?.status==="open"?"GIỮ VÒNG · ĐỒNG ĐỘI BẮN LÕI":"MỘT TÀU VÀO VÒNG QUÉT & NGỪNG BẮN";
  if(m.phase==="warden")return m.boss.open?"LÕI ĐÃ MỞ · BẮN VÀO ĐIỂM SÁNG":"HỘ VỆ ĐANG KHÓA LÕI · NÉ ĐÒN BẮN";
  if(m.phase==="extract")return "CẢ HAI TÀU GIỮ CÙNG MỘT CỔNG";
  if(m.phase==="won")return m.loot?"ĐÃ THOÁT CÙNG KIỆN HÀNG":"ĐÃ THOÁT AN TOÀN";
  return "NHIỆM VỤ THẤT BẠI";
}
function drawExpedition(m){
  const b=m.boss;
  if(b){
    ctx.save();ctx.translate(b.x,b.y);
    if(b.warning){
      ctx.fillStyle="#fa686c30";ctx.beginPath();
      ctx.moveTo(0,15);ctx.lineTo(-155,156);ctx.lineTo(155,156);ctx.closePath();ctx.fill();
    }
    ctx.fillStyle=b.open?"#422a53":"#24446a";ctx.strokeStyle=b.open?"#ffd680":"#8fbbff";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-70,12);ctx.lineTo(-42,-27);ctx.lineTo(42,-27);ctx.lineTo(70,12);
    ctx.lineTo(36,26);ctx.lineTo(-36,26);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle=b.open?"#fff7bd":"#5c7da5";ctx.beginPath();ctx.arc(0,19,b.open?14:8,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#1c1d3c";ctx.fillRect(-55,-37,110,5);
    ctx.fillStyle="#ffac8f";ctx.fillRect(-55,-37,110*b.hp/b.maxHp,5);
    ctx.restore();
  }
  for(const shot of m.shots){
    ctx.fillStyle="#ff8c9b";ctx.beginPath();ctx.arc(shot.x,shot.y,6,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#fff4ef";ctx.fillRect(shot.x-2,shot.y-2,4,4);
  }
  if(m.phase!=="extract")return;
  for(const pad of m.pads){
    const premium=pad.id==="salvage", color=premium?"#ffc66a":"#8cffcb";
    const active=m.pad===pad.id;
    ctx.save();ctx.strokeStyle=color;ctx.fillStyle=premium?"#ffa55128":"#46fecf28";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(pad.x,pad.y,pad.r,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(active){
      ctx.lineWidth=6;ctx.beginPath();
      ctx.arc(pad.x,pad.y,pad.r-5,-Math.PI/2,-Math.PI/2+Math.PI*2*m.hold/pad.required);ctx.stroke();
    }
    label(premium?"KIỆN HÀNG +200":"THOÁT AN TOÀN +75",pad.x,pad.y-10,14,color);
    label(active?(Math.max(0,(pad.required-m.hold)/30).toFixed(1)+"s"):(premium?"4.5s":"2.5s"),pad.x,pad.y+12,15,color);
    ctx.restore();
  }
}

function render(){const s=state?.state;if(!s)return;renderBack(s);if(game==="pong")drawPong(s);if(game==="snake")drawSnake(s);if(game==="meteor")drawMeteor(s);if(s.map)label(s.map.name,480,game==="pong"?114:35,16,"#b5fce8")}

const invitedCode = params.get("room")?.toUpperCase();
const selectedGame = params.get("game");
if (allowedRoom.test(invitedCode || "")) {
  const savedToken = readSavedRoom(invitedCode);
  if (savedToken) {
    api("sync", { code: invitedCode, token: savedToken, input: {} }).then(enter).catch(error => {
      if (error.status === 400) setSavedRoom(null);
      openRoom("join", invitedCode);
      text("#notice", error.status === 400 ? error.message : "Chưa khôi phục được phòng. Bấm Vào phòng để thử lại.");
    });
  } else openRoom("join", invitedCode);
}
else if (params.get("play") === "starfall") openRoom("create", "meteor", "expedition");
else if (Object.hasOwn(info, selectedGame)) openRoom("create", selectedGame);
