'use strict';
// 用电脑玩家自动对局，验证规则引擎在 4/6/8 人地图上都能完整跑完。
const assert = require('assert');
const { Game, sumRes } = require('../server/games/catan/game');
const { botAction } = require('../server/games/catan/bot');
const { RES, LAYOUTS } = require('../server/games/catan/board');

function invariants(g) {
  const size = g.layout.bank;
  for (const k of RES) {
    const total = g.bank[k] + g.players.reduce((s, p) => s + p.res[k], 0);
    assert.strictEqual(total, size, `资源守恒失败: ${k} ${total}`);
    assert(g.bank[k] >= 0, '银行为负');
    for (const p of g.players) assert(p.res[k] >= 0, '手牌为负');
  }
  // 距离规则
  for (const vid of Object.keys(g.buildings)) for (const a of g.board.vertices[vid].adj) assert(!g.buildings[a], '距离规则被破坏');
  for (const p of g.players) {
    const s = Object.values(g.buildings).filter((b) => b.owner === p.id && b.type === 'settlement').length;
    const c = Object.values(g.buildings).filter((b) => b.owner === p.id && b.type === 'city').length;
    const r = Object.values(g.roads).filter((o) => o === p.id).length;
    assert.strictEqual(s + p.pieces.settlement, 5);
    assert.strictEqual(c + p.pieces.city, 4);
    assert.strictEqual(r + p.pieces.road, 15);
  }
}

function run(size, nPlayers, special) {
  const players = Array.from({ length: nPlayers }, (_, i) => ({ id: 'p' + i, name: 'Bot' + i, color: '#000' }));
  const g = new Game({ size, targetVP: 10, specialBuild: special }, players);
  let steps = 0;
  const counts = {};
  while (g.phase !== 'ended' && steps < 40000) {
    steps++;
    let acted = false;
    for (const p of g.players) {
      const a = botAction(g, p.id);
      if (!a) continue;
      const r = g.act(p.id, a);
      if (!r.ok) throw new Error(`动作失败 ${JSON.stringify(a)} sub=${g.sub}: ${r.error}`);
      counts[a.type] = (counts[a.type] || 0) + 1;
      acted = true;
      break;
    }
    if (!acted) throw new Error('卡死：没有玩家可以行动 sub=' + g.sub);
    if (steps % 50 === 0) invariants(g);
    // 视图不应抛错
    if (steps % 200 === 0) for (const p of g.players) JSON.stringify(g.view(p.id, true));
  }
  invariants(g);
  assert.strictEqual(g.phase, 'ended', `${size} 人地图未在步数内结束`);
  const w = g.P(g.winner);
  return { turns: g.turnCount, steps, winner: w.name, vp: g.vp(w), counts };
}

const configs = [
  [4, 2, false], [4, 3, false], [4, 4, false],
  [6, 5, true], [6, 6, true], [6, 6, false],
  [8, 7, true], [8, 8, true], [8, 8, false],
];
let total = 0;
for (const [size, n, sp] of configs) {
  for (let k = 0; k < 4; k++) {
    const r = run(size, n, sp);
    total++;
    if (k === 0) console.log(`地图${size} 玩家${n} 特殊建造=${sp}: ${r.turns} 回合, 胜者 ${r.winner} ${r.vp} 分, 动作 ${JSON.stringify(r.counts)}`);
  }
}
// 规则单测：手动场景
{
  const g = new Game({ size: 4 }, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]);
  const first = g.cur().id;
  assert.strictEqual(g.act(first === 'a' ? 'b' : 'a', { type: 'settlement', vertex: 0 }).ok, false, '非当前玩家不能放置');
  assert.strictEqual(g.act(first, { type: 'roll' }).ok, false, '初始阶段不能掷骰');
  assert.ok(g.act(first, { type: 'settlement', vertex: 0 }).ok);
  assert.strictEqual(g.act(first, { type: 'road', edge: 999 }).ok, false);
  const far = g.board.edges.find((e) => !e.v.includes(0)).id;
  assert.strictEqual(g.act(first, { type: 'road', edge: far }).ok, false, '道路必须连接新村庄');
  const adj = g.board.vertices[0].adj[0];
  const second = g.players[1].id;
  g.act(first, { type: 'road', edge: g.board.vertices[0].edges[0] });
  assert.strictEqual(g.act(second, { type: 'settlement', vertex: adj }).ok, false, '距离规则');
  const v = g.view(first);
  assert.strictEqual(v.players.find((p) => p.id === second).res, null, '他人手牌应隐藏');
}

// 构造指定手牌和落点，按实际座次测试跳过、续建和交易。
function mainPhase() {
  const players = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id }));
  const g = new Game({ size: 6, specialBuild: true }, players);
  g.phase = 'play';
  g.sub = 'main';
  g.turnCount = 5;
  return g;
}
function act(g, p, type, data = {}) {
  const result = g.act(p.id, { type, ...data });
  assert.ok(result.ok, `${type}: ${result.error}`);
  return result.events;
}

{
  const g = mainPhase();
  const [a, b, c, d] = g.players;
  Object.assign(b.res, { wood: 1, brick: 1 }); // 没有可连接的道路
  Object.assign(c.res, { wheat: 2, ore: 3 }); // 没有村庄可升级
  Object.assign(d.res, { sheep: 1, wheat: 1, ore: 1 });
  g.devDeck = [];
  assert.deepStrictEqual(act(g, a, 'endTurn'), [{ type: 'turn', pid: b.id }]);
  assert.strictEqual(g.turnCount, 6);
  assert.strictEqual(g.sub, 'roll');
  assert.strictEqual(g.special, null);
}
{
  const g = mainPhase();
  const [a, b, c, d] = g.players;
  g.buildings[0] = { owner: c.id, type: 'settlement' };
  Object.assign(c.res, { wood: 2, brick: 2 });
  Object.assign(d.res, { sheep: 1, wheat: 1, ore: 1 });
  assert.deepStrictEqual(act(g, a, 'endTurn'), [{ type: 'special', pid: c.id }]);
  assert.strictEqual(g.act(b.id, { type: 'endSpecial' }).ok, false);
  act(g, c, 'road', { edge: g.legalRoads(c.id)[0] });
  assert.deepStrictEqual(g.activePlayers(), [c.id], '仍可继续建造');
  const events = act(g, c, 'road', { edge: g.legalRoads(c.id)[0] });
  assert.deepStrictEqual(events.at(-1), { type: 'special', pid: d.id }, '只够买发展卡也应保留机会');
  act(g, d, 'endSpecial');
  assert.strictEqual(g.cur(), b, '跳过特殊建造不跳过正常回合');
  assert.strictEqual(g.turnCount, 6);
}
{
  const g = mainPhase();
  const [a, b, c, d] = g.players;
  g.devDeck = ['knight'];
  for (const p of [b, c]) Object.assign(p.res, { sheep: 1, wheat: 1, ore: 1 });
  Object.assign(d.res, { wood: 1, brick: 1, sheep: 1, wheat: 3, ore: 3 });
  d.pieces.road = 0;
  g.roads[0] = d.id;
  act(g, a, 'endTurn');
  act(g, b, 'buyDev');
  assert.deepStrictEqual(g.activePlayers(), [d.id], '发展卡刚售罄，跳过只能买卡的玩家');
  const vertex = g.legalSettlements(d.id)[0];
  act(g, d, 'settlement', { vertex });
  assert.deepStrictEqual(g.activePlayers(), [d.id], '仍可升级刚建好的村庄');
  act(g, d, 'city', { vertex });
  assert.strictEqual(g.sub, 'roll');
  assert.strictEqual(g.cur(), b);
}
{
  const g = mainPhase();
  const [a, b, c, d] = g.players;
  a.res.wood = 1;
  b.res.ore = 3;
  Object.assign(c.res, { ore: 1, wheat: 2 });
  Object.assign(d.res, { ore: 2, wheat: 1 });
  act(g, a, 'proposeTrade', { give: { wood: 1 }, get: { ore: 2, wheat: 1 } });
  const { id, responses } = g.trade;
  assert.deepStrictEqual(responses, { [b.id]: 'reject', [c.id]: 'reject', [d.id]: 'pending' });
  assert.strictEqual(botAction(g, b.id), null, '资源不足无需再调度电脑回应');
  assert.strictEqual(g.act(c.id, { type: 'respondTrade', id, accept: true }).ok, false);
  act(g, d, 'respondTrade', { id, accept: true });
  act(g, a, 'confirmTrade', { id, with: d.id });
  assert.strictEqual(d.res.wood, 1);
  assert.strictEqual(a.res.ore, 2);
  assert.strictEqual(a.res.wheat, 1);
}
{
  const g = mainPhase();
  const [a, b] = g.players;
  a.res.wood = b.res.ore = 1;
  act(g, a, 'proposeTrade', { give: { wood: 1 }, get: { ore: 1 } });
  act(g, b, 'respondTrade', { id: g.trade.id, accept: true });
  a.dev.push({ type: 'monopoly', turn: 1 });
  act(g, a, 'playDev', { card: 'monopoly', res1: 'ore' });
  assert.ok(Object.values(g.trade.responses).every(s => s === 'reject'), '失去交易所需手牌后自动拒绝');
  const saved = JSON.parse(JSON.stringify(g));
  saved.trade.responses[b.id] = 'pending';
  assert.strictEqual(Game.fromJSON(saved).trade.responses[b.id], 'reject');
  saved.trade = null;
  saved.sub = 'special';
  saved.special = { queue: [1, 2, 3], i: 0 };
  const restored = Game.fromJSON(saved);
  assert.strictEqual(restored.sub, 'roll', '旧存档恢复后自动跳过无法建造的玩家');
  assert.strictEqual(restored.cur().id, b.id);
}
console.log(`✅ 规则引擎模拟通过：共 ${total} 局完整对局，特殊建造自动跳过与交易自动拒绝场景通过。`);
