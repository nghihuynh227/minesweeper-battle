"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = fs.readFileSync(path.resolve(__dirname, "../arcade-online.js"), "utf8");
const { fresh, tick } = vm.runInNewContext(source + "\n({ fresh, tick })", {
  require, module: { exports: {} }, setInterval, clearInterval
});
const room = (id = 0) => ({ game: "meteor", state: fresh("meteor", id), rev: 0, players: [{ input: {} }, { input: {} }] });

test("Plasma needs both pilots firing in formation and does double damage", () => {
  const r = room(1);
  const s = r.state;
  s.spawn = 100;
  s.tick = 17;
  r.players[0].input.fire = r.players[1].input.fire = true;
  tick(r);
  assert.equal(s.formation, false);
  assert.equal(s.bullets.some(b => b.plasma), false);
  s.players[0].x = 480;
  s.players[1].x = 560;
  s.tick = 35;
  r.players[1].input.fire = false;
  tick(r);
  assert.equal(s.formation, true);
  assert.equal(s.bullets.some(b => b.plasma), false);
  s.tick = 53;
  r.players[1].input.fire = true;
  const target = { x: 520, y: s.players[0].y - 37, r: 12, dx:0, speed:0, hp:2 };
  s.rocks.push(target);
  tick(r);
  assert.equal(target.hp, 0);
  assert.equal(s.rocks.length, 0);
  assert.equal(s.linkFlash, 12);
  assert.equal(s.score, 10);
});

test("either pilot can collect repair salvage for the shared hull after four kills", () => {
  const r = room(2), s = r.state;
  s.spawn = 100;
  s.kills = 3;
  s.lives = 3;
  s.rocks.push({ x: 480, y: 370, r: 14, dx:0, speed:0, hp:1 });
  s.bullets.push({ x: 480, y: 381 });
  tick(r);
  assert.equal(s.pickups.length, 1);
  s.players[1].x = 480;
  s.players[1].y = s.pickups[0].y + 2.1;
  tick(r);
  assert.equal(s.pickups.length, 0);
  assert.equal(s.lives, 4);
  assert.equal(s.repairFlash, 45);
});

test("simultaneous ship collisions do not drain two lives, but a missed rock still costs hull", () => {
  const r = room(), s = r.state;
  s.spawn = 100;
  for (const p of s.players) s.rocks.push({x:p.x,y:p.y,r:16,dx:0,speed:0,hp:2});
  tick(r);
  assert.equal(s.lives, 4);
  assert.equal(s.rocks.length, 0);
  assert.equal(s.shield, 36);
  s.rocks.push({x:580,y:560,r:16,dx:0,speed:0,hp:2});
  tick(r);
  assert.equal(s.lives, 3);
});
