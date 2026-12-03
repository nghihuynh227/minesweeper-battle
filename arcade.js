"use strict";
const $=s=>document.querySelector(s),canvas=$("#board"),ctx=canvas.getContext("2d");
const info={pong:{title:"NEON RALLY",controls:"W / S hoặc ↑ / ↓ để đỡ bóng"},snake:{title:"GRID CLASH",controls:"WASD hoặc phím mũi tên để đổi hướng"},meteor:{title:"STARFALL",controls:"WASD / phím mũi tên di chuyển · Space bắn"}};
const cards = [...document.querySelectorAll("button[data-game]")];
const allowedRoom = /^[A-F0-9]{6}$/;
let game = new URLSearchParams(location.search).get("game") || "pong";
let room = "", token = "", seat = -1, playing = false, state = null;
const keys = new Set();
let busy = false;

function notice(text) { $("#notice").textContent = text; }

function selectGame(id) {
  game = Object.hasOwn(info, id) ? id : "pong";
  cards.forEach(card => {
    const selected = card.dataset.game === game;
    card.classList.toggle("active", selected);
    card.setAttribute("aria-pressed", String(selected));
  });
  $("#room-selection").textContent = cards.find(card => card.dataset.game === game).querySelector("b").textContent;
}

selectGame(game);
cards.forEach(card => card.addEventListener("click", () => {
  selectGame(card.dataset.game);
  notice("Tạo phòng rồi gửi link để bạn bè vào chơi.");
}));

async function api(action, data = {}) {
  const response = await fetch("/arcade-api", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data })
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.error || "Máy chủ không phản hồi"), { status: response.status });
  return payload;
}

function enter(data) {
  room = data.state.code;
  token = data.token;
  seat = data.state.seat;
  game = data.state.game;
  state = data.state;
  playing = false;
  $("#match-notice").append($("#notice"));
  $("#lobby-content").hidden = true;
  $("#match").hidden = false;
  $("#room").textContent = "Phòng " + room + " · " + (seat === 0 ? "Chủ phòng" : "Người chơi 2");
  $("#title").textContent = info[game].title;
  $("#controls").textContent = info[game].controls;
  $("#link").hidden = false;
  $("#link").value = location.origin + "/arcade?room=" + room;
  $("#copy").hidden = false;
  $("#wait").hidden = false;
  $("#wait").textContent = "Đang chờ người chơi thứ hai…";
  notice(seat === 0 ? "Gửi link mời để bạn bè vào phòng." : "Bạn đã vào phòng.");
  history.replaceState(null, "", "/arcade?room=" + room);
  $("#title").focus();
  render();
  sync();
}

async function requestRoom(action, data) {
  if (busy) return;
  busy = true;
  $("#create").disabled = true;
  $("#join").disabled = true;
  notice("Đang kết nối…");
  try { enter(await api(action, { ...data, name: $("#name").value.trim() || "Player" })); }
  catch (error) { notice(error.message); }
  finally {
    busy = false;
    $("#create").disabled = false;
    $("#join").disabled = false;
  }
}

$("#create").addEventListener("click", () => requestRoom("create", { game }));
$("#join-form").addEventListener("submit", event => {
  event.preventDefault();
  const code = $("#code").value.trim().toUpperCase();
  if (!allowedRoom.test(code)) {
    notice("Nhập mã phòng gồm 6 ký tự.");
    $("#code").focus();
    return;
  }
  requestRoom("join", { code });
});
$("#code").oninput = event => {
  event.target.value = event.target.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 6);
};
$("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("#link").value);
    $("#copy").textContent = "Đã sao chép";
    setTimeout(() => { $("#copy").textContent = "Sao chép link mời"; }, 1600);
  } catch {
    $("#link").focus();
    $("#link").select();
    notice("Link đã được chọn. Bạn có thể sao chép thủ công.");
  }
};
$("#leave").onclick = async () => {
  try { await api("leave", { code: room, token }); } catch {}
  location.href = "/arcade";
};
window.addEventListener("keydown", event => {
  if (!token || event.target.closest?.("button, input, a")) return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  keys.add(event.code);
});
window.addEventListener("keyup", event => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());
document.querySelectorAll(".touchpad button").forEach(button => {
  const key = button.dataset.key;
  button.addEventListener("pointerdown", event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    keys.add(key);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, () => keys.delete(key));
  }
});
function getInput(){let up=keys.has("KeyW")||keys.has("ArrowUp"),down=keys.has("KeyS")||keys.has("ArrowDown"),left=keys.has("KeyA")||keys.has("ArrowLeft"),right=keys.has("KeyD")||keys.has("ArrowRight");let dir=up?"U":down?"D":left?"L":right?"R":null;return {up,down,left,right,dir,fire:keys.has("Space")||keys.has("Enter")}}
async function sync() {
  if (!token) return;
  try {
    const data = await api("sync", { code: room, token, input: getInput() });
    state = data.state;
    const both = state.players.length === 2;
    playing = both && !state.ended;
    $("#statusdot").classList.toggle("live", playing);
    $("#title").textContent = info[game].title;
    $("#players").textContent = state.players.map(player => player.name).join(" · ");
    $("#wait").hidden = playing;
    if (state.ended) {
      $("#wait").textContent = game === "meteor" ? "Điểm của đội: " + (state.state?.score ?? 0)
        : state.winner === seat ? "Bạn thắng!" : state.winner === -1 ? "Hòa" : "Bạn thua";
    } else if (!both) {
      $("#wait").textContent = "Đang chờ người chơi thứ hai…";
    }
    render();
  } catch (error) {
    notice(error.message);
    if (error.status === 400) {
      token = "";
      playing = false;
      keys.clear();
      $(".invite").hidden = true;
      $("#statusdot").classList.remove("live");
      $("#wait").hidden = false;
      $("#wait").textContent = "Phòng đã đóng. Rời phòng để quay về sảnh.";
      return;
    }
  }
  setTimeout(sync, 40);
}
function bg(){let g=ctx.createLinearGradient(0,0,0,540);g.addColorStop(0,"#092633");g.addColorStop(.58,"#0a1a27");g.addColorStop(1,"#101520");ctx.fillStyle=g;ctx.fillRect(0,0,960,540);const floor=ctx.createLinearGradient(0,80,0,540);floor.addColorStop(0,"#103943");floor.addColorStop(1,"#0a1921");ctx.beginPath();ctx.moveTo(160,55);ctx.lineTo(800,55);ctx.lineTo(952,530);ctx.lineTo(8,530);ctx.closePath();ctx.fillStyle=floor;ctx.fill();ctx.strokeStyle="#41e6d355";ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle="#41e6d320";ctx.lineWidth=1;for(let i=0;i<=12;i++){let x=480+(i-6)*76;ctx.beginPath();ctx.moveTo(480+(x-480)*.12,55);ctx.lineTo(x,530);ctx.stroke()}for(let i=1;i<=9;i++){let t=i/9,y=55+475*t*t,w=320+150*t;ctx.beginPath();ctx.moveTo(480-w,y);ctx.lineTo(480+w,y);ctx.stroke()}for(let i=0;i<35;i++){let x=(i*157+43)%960,y=(i*97+21)%240;ctx.fillStyle=i%2?"#c4fff326":"#fddc9e25";ctx.fillRect(x,y,2,2)}}
function label(t,x,y,size=24,color="#eff5ff"){ctx.fillStyle=color;ctx.font="600 "+size+"px monospace";ctx.textAlign="center";ctx.fillText(t,x,y)}
function voxel(x,y,w,h,top,front,side,d=5){ctx.fillStyle=side;ctx.fillRect(x+w-d,y+d,d,h-d);ctx.fillStyle=front;ctx.fillRect(x,y+d,w-d,h-d);ctx.fillStyle=top;ctx.beginPath();ctx.moveTo(x,y+d);ctx.lineTo(x+d,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w-d,y+d);ctx.closePath();ctx.fill();ctx.fillStyle="#ffffff55";ctx.fillRect(x+d,y+d,Math.max(1,w-2*d),2)}
function drawPong(s){ctx.save();ctx.setLineDash([9,13]);ctx.strokeStyle="#d4f8ff4d";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(480,55);ctx.lineTo(480,525);ctx.stroke();ctx.setLineDash([]);for(let i=0;i<2;i++){let x=i?922:25,y=s.paddles[i]-56,c=i?"#ff916f":"#69f4d5";ctx.shadowBlur=17;ctx.shadowColor=c;let grad=ctx.createLinearGradient(x,y,x+18,y);grad.addColorStop(0,"#f3ffff");grad.addColorStop(.2,c);grad.addColorStop(1,i?"#ab3e67":"#258d9c");ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,16,112,8);ctx.fill()}ctx.shadowBlur=24;ctx.shadowColor="#f4fff6";let ball=ctx.createRadialGradient(s.ball.x-3,s.ball.y-4,1,s.ball.x,s.ball.y,13);ball.addColorStop(0,"#ffffff");ball.addColorStop(.45,"#effff4");ball.addColorStop(1,"#7ce9d1");ctx.fillStyle=ball;ctx.beginPath();ctx.arc(s.ball.x,s.ball.y,11,0,Math.PI*2);ctx.fill();ctx.restore();label(s.score[0],420,78,42,"#8fffe0");label(s.score[1],540,78,42,"#ffad8c")}
function drawSnake(s){let cw=960/s.grid.w,ch=540/s.grid.h;ctx.strokeStyle="#9af9ed1a";ctx.lineWidth=1;for(let x=0;x<=s.grid.w;x++){ctx.beginPath();ctx.moveTo(x*cw,0);ctx.lineTo(x*cw,540);ctx.stroke()}for(let y=0;y<=s.grid.h;y++){ctx.beginPath();ctx.moveTo(0,y*ch);ctx.lineTo(960,y*ch);ctx.stroke()}let fx=(s.food.x+.5)*cw,fy=(s.food.y+.5)*ch;ctx.save();ctx.shadowBlur=22;ctx.shadowColor="#ff9e82";ctx.fillStyle="#ffb08d";ctx.beginPath();ctx.arc(fx,fy,Math.min(cw,ch)*.28,0,Math.PI*2);ctx.fill();ctx.restore();for(let i=0;i<2;i++){let sn=s.snakes[i],c=i?"#ff9b77":"#7cf4d4";sn.body.forEach((p,j)=>{let x=p.x*cw+1.5,y=p.y*ch+1.5,w=cw-3,h=ch-3;ctx.save();ctx.globalAlpha=sn.alive?1:.35;ctx.shadowBlur=j===0?12:4;ctx.shadowColor=c;let grad=ctx.createLinearGradient(x,y,x+w,y+h);grad.addColorStop(0,j===0?"#f5fff0":c);grad.addColorStop(1,i?"#b45166":"#287f91");ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(8,w*.28));ctx.fill();ctx.restore();if(j===0){ctx.fillStyle="#10222a";ctx.fillRect(x+w*.6,y+h*.22,3,3);ctx.fillRect(x+w*.78,y+h*.22,3,3)}})}label(s.score[0],400,36,19,"#8fffe0");label(s.score[1],560,36,19,"#ffad8c")}
function drawMeteor(s){for(let i=0;i<2;i++){let p=s.players[i],c=i?"#c9a5ff":"#7cf4d4";ctx.save();ctx.shadowBlur=18;ctx.shadowColor=c;ctx.fillStyle="#ffb86b";ctx.beginPath();ctx.moveTo(p.x,p.y+9);ctx.lineTo(p.x-6,p.y+23);ctx.lineTo(p.x,p.y+18);ctx.lineTo(p.x+6,p.y+23);ctx.closePath();ctx.fill();ctx.fillStyle=i?"#9877d6":"#28a9a1";ctx.beginPath();ctx.moveTo(p.x-17,p.y+13);ctx.lineTo(p.x-9,p.y-5);ctx.lineTo(p.x,p.y-21);ctx.lineTo(p.x+9,p.y-5);ctx.lineTo(p.x+17,p.y+13);ctx.lineTo(p.x,p.y+7);ctx.closePath();ctx.fill();ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(p.x,p.y-21);ctx.lineTo(p.x+12,p.y+12);ctx.lineTo(p.x,p.y+7);ctx.lineTo(p.x-12,p.y+12);ctx.closePath();ctx.fill();ctx.fillStyle="#faffea";ctx.fillRect(p.x-2,p.y-10,4,11);ctx.restore()}for(let b of s.bullets){ctx.save();ctx.fillStyle="#fff4bc";ctx.shadowBlur=12;ctx.shadowColor="#8cf7d3";ctx.fillRect(b.x-2,b.y-7,4,13);ctx.restore()}for(let r of s.rocks){let pts=[];for(let j=0;j<9;j++){let a=j*Math.PI*2/9,rr=r.r*(.82+.18*Math.sin(j*17+r.x*.03));pts.push({x:r.x+Math.cos(a)*rr,y:r.y+Math.sin(a)*rr})}ctx.save();ctx.fillStyle="#6d5160";ctx.beginPath();ctx.moveTo(pts[0].x+4,pts[0].y+6);pts.slice(1).forEach(q=>ctx.lineTo(q.x+4,q.y+6));ctx.closePath();ctx.fill();let grad=ctx.createLinearGradient(r.x-r.r,r.y-r.r,r.x+r.r,r.y+r.r);grad.addColorStop(0,"#f3b887");grad.addColorStop(.45,"#b57a6c");grad.addColorStop(1,"#755469");ctx.fillStyle=grad;ctx.strokeStyle="#ffd5ad";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);pts.slice(1).forEach(q=>ctx.lineTo(q.x,q.y));ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()}label("SCORE "+s.score,100,35,16,"#8fffe0");label("LIVES "+s.lives,850,35,16,"#ffb18e")}
function render(){bg();let s=state?.state;if(!s)return;if(game==="pong")drawPong(s);if(game==="snake")drawSnake(s);if(game==="meteor")drawMeteor(s)}
function boot(){
  const code = new URLSearchParams(location.search).get("room")?.toUpperCase();
  if (!allowedRoom.test(code || "")) return;
  $("#code").value = code;
  notice("Bạn được mời vào phòng " + code + ". Nhập tên rồi bấm Vào.");
  $("#name").focus();
}boot();let lastPaint=0;function paint(){const now=performance.now();if(state&&now-lastPaint>=1000/30){lastPaint=now;render()}requestAnimationFrame(paint)}requestAnimationFrame(paint);
