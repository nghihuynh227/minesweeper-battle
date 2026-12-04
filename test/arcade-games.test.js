"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const http = require("node:http");
const { test } = require("node:test");
const cwd = path.resolve(__dirname, "..");
const simSource = fs.readFileSync(path.join(cwd, "arcade-online.js"), "utf8");
const { fresh, tick, spawnFood } = vm.runInNewContext(simSource + "\n({ fresh, tick, spawnFood })", {
  require, module: { exports: {} }, setInterval, clearInterval
});
const room = (game, id) => ({ game, state: fresh(game, id), rev: 0, players: [{input:{}},{input:{}}] });

test("Neon Rally arenas have unique dimensions and bounce at their rails", () => {
  const dimensions = new Set();
  for (let id = 0; id < 3; id++) {
    const r = room("pong", id);
    const { map, ball } = r.state;
    r.state.serve = 0;
    dimensions.add(map.race.join(","));
    ball.y = map.race[0] + 11; ball.vy = -5;
    tick(r);
    assert.equal(ball.y, map.race[0] + 11);
    assert.equal(ball.vy, 5);
    ball.x = 51; ball.vx = -16; ball.y = r.state.paddles[0]; ball.vy = 0;
    tick(r);
    assert.equal(ball.x, 50);
    assert.equal(ball.vx, 16);
  }
  assert.equal(dimensions.size, 3);
});

test("Grid Clash can never spawn food in walls and resolves same-cell head collision simultaneously", () => {
  for (let id = 0; id < 3; id++) {
    const r = room("snake", id), s = r.state;
    for (let i = 0; i < 40; i++) {
      const food = spawnFood(s);
      assert.ok(food && !s.walls.some(p => p.x === food.x && p.y === food.y));
    }
    s.snakes[0].body = [{x:9,y:10},{x:8,y:10}];
    s.snakes[1].body = [{x:11,y:10},{x:12,y:10}];
    for (let i = 0; i < 5; i++) tick(r);
    assert.equal(r.rev, 0);
    tick(r);
    assert.equal(r.rev, 1);
    assert.equal(r.ended, true);
    assert.equal(r.winner, -1);
  }
  const r = room("snake", 1);
  r.state.snakes[0].body = [{x:15,y:5},{x:14,y:5}];
  r.state.tick = 5;
  tick(r);
  assert.equal(r.state.snakes[0].alive, false);
  assert.equal(r.winner, 1);
});

test("Starfall drifts by sector, advances waves and awards heavy rock once", () => {
  const r = room("meteor", 1), s = r.state;
  tick(r);
  assert.equal(Math.abs(s.rocks[0].dx), 1.35);
  s.tick = 539;
  tick(r);
  assert.equal(s.wave, 2);
  s.rocks = [{x:400,y:201,r:24,speed:2,dx:0,hp:1,heavy:true}];
  s.bullets = [{x:400,y:211},{x:400,y:211}];
  tick(r);
  assert.equal(s.score, 20);
  assert.equal(s.rocks.length, 0);
  assert.equal(s.bullets.length, 1);
});

test("two clients reach each arcade game via the PlayGrid server and receive independent seats", async t => {
  const listener = http.createServer();
  const port = await new Promise(resolve => listener.listen(0, "127.0.0.1", () => resolve(listener.address().port)));
  await new Promise(resolve => listener.close(resolve));
  const url = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["server.js"], { cwd, env: { ...process.env, PORT: String(port) } });
  t.after(() => child.kill());
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("server did not start")), 4000);
    child.once("exit", code => { clearTimeout(timeout); reject(new Error("server exited: " + code)); });
    child.stdout.once("data", () => { clearTimeout(timeout); resolve(); });
  });
  const page = await fetch(url + "/arcade");
  const html = await page.text();
  assert.match(html, /PlayGrid/);
  const api = async (action, data) => {
    const response = await fetch(url + "/arcade-api", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...data})});
    assert.equal(response.status, 200);
    return response.json();
  };
  for (const game of ["pong","snake","meteor"]) {
    const a = await api("create", { game, name:"Player One" });
    const code = a.state.code;
    const idle = await api("sync", { code, token:a.token, rev:a.state.rev });
    assert.equal(Object.hasOwn(idle.state, "state"), false);
    const b = await api("join", { code, name:"Player Two" });
    assert.equal(b.state.seat, 1);
    assert.ok(b.state.state.map.name);
    const nowPlaying = await api("sync", { code, token:a.token, rev:a.state.rev });
    assert.equal(nowPlaying.state.seat, 0);
    assert.equal(nowPlaying.state.state.map.name, b.state.state.map.name);
    await api("leave", { code, token:a.token });
  }
});
