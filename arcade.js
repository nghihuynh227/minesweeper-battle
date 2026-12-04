"use strict";

const $ = selector => document.querySelector(selector);
const canvas = $("#board");
const ctx = canvas.getContext("2d");
const dialog = $("#room-dialog");
const info = {
  pong: { title: "Neon Rally", controls: "W / S hoặc ↑ / ↓ để đỡ bóng" },
  snake: { title: "Grid Clash", controls: "WASD hoặc phím mũi tên để đổi hướng" },
  meteor: { title: "Starfall", controls: "WASD / phím mũi tên di chuyển · Space bắn" }
};
const allowedRoom = /^[A-F0-9]{6}$/;
const params = new URLSearchParams(location.search);
const keys = new Set();
let game, room, token, seat, state;
let playing = false;
let busy = false;
let action = "create";
let filter = "all";
let retryDelay = 0;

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
    card.hidden = (filter !== "all" && filter !== card.dataset.category) || !text.includes(query);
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

function openRoom(mode, value = "") {
  action = mode;
  const joining = mode === "join";
  if (!joining) game = value;
  $("#room-title").textContent = joining ? "Vào phòng" : info[game].title;
  $("#room-intro").textContent = joining
    ? (value ? "Bạn có lời mời chơi. Nhập tên rồi vào phòng." : "Nhập mã phòng bạn nhận được từ bạn bè.")
    : "Tạo phòng cho 2 người. Bạn sẽ nhận được link mời.";
  $("#join-fields").hidden = !joining;
  $("#code").value = joining ? value : "";
  $("#submit-room").textContent = joining ? "Vào phòng" : "Tạo phòng mới";
  $("#notice").textContent = "";
  dialog.showModal();
}

document.querySelectorAll("button[data-game]").forEach(button => {
  button.addEventListener("click", () => openRoom("create", button.dataset.game));
});
$("#featured-game").addEventListener("click", () => openRoom("create", "meteor"));
$("#open-join").addEventListener("click", () => openRoom("join"));
$("#close-dialog").addEventListener("click", () => { if (!busy) dialog.close(); });
dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
$("#code").addEventListener("input", event => {
  event.target.value = event.target.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 6);
});

async function api(action, data = {}) {
  const response = await fetch("/arcade-api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data })
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.error || "Máy chủ không phản hồi"), { status: response.status });
  return payload;
}

$("#room-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  const code = $("#code").value.trim().toUpperCase();
  const joining = action === "join";
  if (joining && !allowedRoom.test(code)) {
    $("#notice").textContent = "Nhập mã phòng gồm 6 ký tự.";
    $("#code").focus();
    return;
  }
  busy = true;
  $("#submit-room").disabled = true;
  $("#close-dialog").disabled = true;
  $("#notice").textContent = "Đang kết nối…";
  try {
    const name = $("#name").value.trim() || "Player";
    enter(await api(action, joining ? { code, name } : { game, name }));
  } catch (error) {
    $("#notice").textContent = error.message || "Không thể kết nối. Thử lại sau.";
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
  playing = false;
  $("#title").textContent = info[game].title;
  $("#controls").textContent = info[game].controls;
  $("#room").textContent = room;
  $("#link").value = new URL("/arcade?room=" + room, location.origin).href;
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
  text("#match-status", state.ended ? "VÁN KẾT THÚC" : playing ? "ĐANG CHƠI" : "ĐANG CHỜ");
  for (const [i, selector] of ["#player-one", "#player-two"].entries()) {
    const player = players[i];
    text(selector, player ? player.name + (i === seat ? " (Bạn)" : "") : "Còn trống");
    $(selector).classList.toggle("empty-seat", !player);
  }
  text("#room-help", players.length === 1 ? "Đang chờ người chơi thứ hai…" : "Đã đủ 2 người.");
  $("#invite").hidden = players.length > 1;
  $("#screen").hidden = !state.state;
  $("#controls").hidden = !playing;
  $("#touchpad").hidden = !playing;
  $("#result").hidden = !state.ended;
  if (state.ended) {
    text("#result", game === "meteor" ? "Điểm của đội: " + (state.state?.score ?? 0)
      : state.winner === seat ? "Bạn thắng!" : state.winner === -1 ? "Hòa" : "Bạn thua");
  }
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

$("#leave").onclick = async () => {
  const leavingToken = token;
  token = "";
  $("#leave").disabled = true;
  try { if (leavingToken) await api("leave", { code: room, token: leavingToken }); }
  catch {}
  location.href = "/arcade";
};

window.addEventListener("keydown", event => {
  if (!playing || event.target.closest?.("button, input, a")) return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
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
    keys.add(key);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, () => keys.delete(key));
  }
});

function getInput() {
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
    const data = await api("sync", { code: room, token, input: getInput() });
    if (!token) return;
    if (retryDelay) text("#match-feedback", "");
    retryDelay = 0;
    state = data.state;
    updateRoom();
  } catch (error) {
    if (!token) return;
    if (error.status === 400) {
      token = "";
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

function bg(){let g=ctx.createLinearGradient(0,0,0,540);g.addColorStop(0,"#092633");g.addColorStop(.58,"#0a1a27");g.addColorStop(1,"#101520");ctx.fillStyle=g;ctx.fillRect(0,0,960,540);const floor=ctx.createLinearGradient(0,80,0,540);floor.addColorStop(0,"#103943");floor.addColorStop(1,"#0a1921");ctx.beginPath();ctx.moveTo(160,55);ctx.lineTo(800,55);ctx.lineTo(952,530);ctx.lineTo(8,530);ctx.closePath();ctx.fillStyle=floor;ctx.fill();ctx.strokeStyle="#41e6d355";ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle="#41e6d320";ctx.lineWidth=1;for(let i=0;i<=12;i++){let x=480+(i-6)*76;ctx.beginPath();ctx.moveTo(480+(x-480)*.12,55);ctx.lineTo(x,530);ctx.stroke()}for(let i=1;i<=9;i++){let t=i/9,y=55+475*t*t,w=320+150*t;ctx.beginPath();ctx.moveTo(480-w,y);ctx.lineTo(480+w,y);ctx.stroke()}for(let i=0;i<35;i++){let x=(i*157+43)%960,y=(i*97+21)%240;ctx.fillStyle=i%2?"#c4fff326":"#fddc9e25";ctx.fillRect(x,y,2,2)}}
function label(t,x,y,size=24,color="#eff5ff"){ctx.fillStyle=color;ctx.font="600 "+size+"px monospace";ctx.textAlign="center";ctx.fillText(t,x,y)}
function voxel(x,y,w,h,top,front,side,d=5){ctx.fillStyle=side;ctx.fillRect(x+w-d,y+d,d,h-d);ctx.fillStyle=front;ctx.fillRect(x,y+d,w-d,h-d);ctx.fillStyle=top;ctx.beginPath();ctx.moveTo(x,y+d);ctx.lineTo(x+d,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-d,y+d);ctx.closePath();ctx.fill();ctx.fillStyle="#ffffff55";ctx.fillRect(x+d,y+d,Math.max(1,w-2*d),2)}
function drawPong(s){ctx.save();ctx.setLineDash([9,13]);ctx.strokeStyle="#d4f8ff4d";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(480,55);ctx.lineTo(480,525);ctx.stroke();ctx.setLineDash([]);for(let i=0;i<2;i++){let x=i?922:25,y=s.paddles[i]-56,c=i?"#ff916f":"#69f4d5";ctx.shadowBlur=17;ctx.shadowColor=c;let grad=ctx.createLinearGradient(x,y,x+18,y);grad.addColorStop(0,"#f3ffff");grad.addColorStop(.2,c);grad.addColorStop(1,i?"#ab3e67":"#258d9c");ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,16,112,8);ctx.fill()}ctx.shadowBlur=24;ctx.shadowColor="#f4fff6";let ball=ctx.createRadialGradient(s.ball.x-3,s.ball.y-4,1,s.ball.x,s.ball.y,13);ball.addColorStop(0,"#ffffff");ball.addColorStop(.45,"#effff4");ball.addColorStop(1,"#7ce9d1");ctx.fillStyle=ball;ctx.beginPath();ctx.arc(s.ball.x,s.ball.y,11,0,Math.PI*2);ctx.fill();ctx.restore();label(s.score[0],420,78,42,"#8fffe0");label(s.score[1],540,78,42,"#ffad8c")}
function drawSnake(s){let cw=960/s.grid.w,ch=540/s.grid.h;ctx.strokeStyle="#9af9ed1a";ctx.lineWidth=1;for(let x=0;x<=s.grid.w;x++){ctx.beginPath();ctx.moveTo(x*cw,0);ctx.lineTo(x*cw,540);ctx.stroke()}for(let y=0;y<=s.grid.h;y++){ctx.beginPath();ctx.moveTo(0,y*ch);ctx.lineTo(960,y*ch);ctx.stroke()}let fx=(s.food.x+.5)*cw,fy=(s.food.y+.5)*ch;ctx.save();ctx.shadowBlur=22;ctx.shadowColor="#ff9e82";ctx.fillStyle="#ffb08d";ctx.beginPath();ctx.arc(fx,fy,Math.min(cw,ch)*.28,0,Math.PI*2);ctx.fill();ctx.restore();for(let i=0;i<2;i++){let sn=s.snakes[i],c=i?"#ff9b77":"#7cf4d4";sn.body.forEach((p,j)=>{let x=p.x*cw+1.5,y=p.y*ch+1.5,w=cw-3,h=ch-3;ctx.save();ctx.globalAlpha=sn.alive?1:.35;ctx.shadowBlur=j===0?12:4;ctx.shadowColor=c;let grad=ctx.createLinearGradient(x,y,x+w,y+h);grad.addColorStop(0,j===0?"#f5fff0":c);grad.addColorStop(1,i?"#b45166":"#287f91");ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(8,w*.28));ctx.fill();ctx.restore();if(j===0){ctx.fillStyle="#10222a";ctx.fillRect(x+w*.6,y+h*.22,3,3);ctx.fillRect(x+w*.78,y+h*.22,3,3)}})}label(s.score[0],400,36,19,"#8fffe0");label(s.score[1],560,36,19,"#ffad8c")}
function drawMeteor(s){for(let i=0;i<2;i++){let p=s.players[i],c=i?"#c9a5ff":"#7cf4d4";ctx.save();ctx.shadowBlur=18;ctx.shadowColor=c;ctx.fillStyle="#ffb86b";ctx.beginPath();ctx.moveTo(p.x,p.y+9);ctx.lineTo(p.x-6,p.y+23);ctx.lineTo(p.x,p.y+18);ctx.lineTo(p.x+6,p.y+23);ctx.closePath();ctx.fill();ctx.fillStyle=i?"#9877d6":"#28a9a1";ctx.beginPath();ctx.moveTo(p.x-17,p.y+13);ctx.lineTo(p.x-9,p.y-5);ctx.lineTo(p.x,p.y-21);ctx.lineTo(p.x+9,p.y-5);ctx.lineTo(p.x+17,p.y+13);ctx.lineTo(p.x,p.y+7);ctx.closePath();ctx.fill();ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(p.x,p.y-21);ctx.lineTo(p.x+12,p.y+12);ctx.lineTo(p.x,p.y+7);ctx.lineTo(p.x-12,p.y+12);ctx.closePath();ctx.fill();ctx.fillStyle="#faffea";ctx.fillRect(p.x-2,p.y-10,4,11);ctx.restore()}for(let b of s.bullets){ctx.save();ctx.fillStyle="#fff4bc";ctx.shadowBlur=12;ctx.shadowColor="#8cf7d3";ctx.fillRect(b.x-2,b.y-7,4,13);ctx.restore()}for(let r of s.rocks){let pts=[];for(let j=0;j<9;j++){let a=j*Math.PI*2/9,rr=r.r*(.82+.18*Math.sin(j*17+r.x*.03));pts.push({x:r.x+Math.cos(a)*rr,y:r.y+Math.sin(a)*rr})}ctx.save();ctx.fillStyle="#6d5160";ctx.beginPath();ctx.moveTo(pts[0].x+4,pts[0].y+6);pts.slice(1).forEach(q=>ctx.lineTo(q.x+4,q.y+6));ctx.closePath();ctx.fill();let grad=ctx.createLinearGradient(r.x-r.r,r.y-r.r,r.x+r.r,r.y+r.r);grad.addColorStop(0,"#f3b887");grad.addColorStop(.45,"#b57a6c");grad.addColorStop(1,"#755469");ctx.fillStyle=grad;ctx.strokeStyle="#ffd5ad";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);pts.slice(1).forEach(q=>ctx.lineTo(q.x,q.y));ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()}label("SCORE "+s.score,100,35,16,"#8fffe0");label("LIVES "+s.lives,850,35,16,"#ffb18e")}
function render(){bg();let s=state?.state;if(!s)return;if(game==="pong")drawPong(s);if(game==="snake")drawSnake(s);if(game==="meteor")drawMeteor(s)}

const invitedCode = params.get("room")?.toUpperCase();
const selectedGame = params.get("game");
if (allowedRoom.test(invitedCode || "")) openRoom("join", invitedCode);
else if (Object.hasOwn(info, selectedGame)) openRoom("create", selectedGame);
