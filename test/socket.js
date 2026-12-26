'use strict';
// 端到端测试：管理员 API、账号登录、WebSocket 对局、禁用踢出、重启后续玩、战绩与排行榜。
// 需要 Node 22.13+（内置 WebSocket 客户端与 node:sqlite）。
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');
const assert = require('assert');

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'catan-test-'));
const ENV = {
  ...process.env,
  PORT,
  DB_PATH: path.join(DB_DIR, 'catan.db'),
  ADMIN_USERNAME: 'admin',
  ADMIN_PASSWORD: 'test-secret',
  BOT_DELAY_MS: '5',
  AFK_TAKEOVER_MS: '200',
};

let srv = null;
async function startServer() {
  srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(__dirname, '..', 'server', 'index.js')], { env: ENV, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    srv.stdout.on('data', (d) => /已启动/.test(d) && resolve());
    srv.once('exit', (c) => reject(new Error('服务器退出 ' + c)));
  });
}
async function stopServer() {
  const p = new Promise((r) => srv.once('exit', r));
  srv.kill('SIGTERM');
  await p;
}

async function http(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function client(name, path = '/catan/ws') {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}${path}`);
  const c = { ws, name, state: null, msgs: [], waiters: [] };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.t === 'room') c.state = m.d;
    c.msgs.push(m);
    c.waiters = c.waiters.filter((w) => !(w.pred(m) && (w.res(m), true)));
  };
  c.closed = new Promise((r) => (ws.onclose = r));
  c.send = (t, d = {}) => ws.send(JSON.stringify({ t, d }));
  c.wait = (pred, ms = 5000) =>
    new Promise((res, rej) => {
      const hit = c.msgs.find(pred);
      if (hit) return res(hit);
      c.waiters.push({ pred, res });
      setTimeout(() => rej(new Error(`${name} 等待超时`)), ms);
    });
  c.open = new Promise((r) => (ws.onopen = r));
  return c;
}

async function loginWS(name, session, path) {
  const c = client(name, path);
  await c.open;
  c.send('hello', { session });
  await c.wait((m) => m.t === 'hello' || m.t === 'auth');
  return c;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  try {
    await startServer();

    // ---------- 管理员 ----------
    assert.strictEqual((await http('POST', '/api/admin/login', { username: 'admin', password: 'wrong' })).status, 403, '错误密码应被拒绝');
    assert.strictEqual((await http('GET', '/api/admin/users')).status, 401, '未登录不能访问管理接口');
    const adm = (await http('POST', '/api/admin/login', { username: 'admin', password: 'test-secret' })).data.token;
    assert.ok(adm);
    const add = await http('POST', '/api/admin/users', { usernames: '小红, 小蓝 小绿 bad name! 小红' }, adm);
    assert.deepStrictEqual(add.data.created, ['小红', '小蓝', '小绿', 'bad']);
    assert.strictEqual(add.data.errors.length, 2, '非法字符与重复账号应报错');
    let users = (await http('GET', '/api/admin/users', null, adm)).data.users;
    const uid = (n) => users.find((u) => u.username === n).id;
    await http('DELETE', `/api/admin/users/${uid('bad')}`, null, adm);
    console.log('✓ 管理员登录与账号管理');

    // ---------- 玩家登录 ----------
    assert.strictEqual((await http('POST', '/api/login', { username: '不存在' })).status, 403);
    const sRed = (await http('POST', '/api/login', { username: '小红' })).data.token;
    const sBlue = (await http('POST', '/api/login', { username: '小蓝' })).data.token;
    const sGreen = (await http('POST', '/api/login', { username: '小绿' })).data.token;
    assert.ok(sRed && sBlue && sGreen);
    const anon = await loginWS('匿名', null);
    assert.ok(anon.msgs.some((m) => m.t === 'auth'), '未登录的 WebSocket 应被要求登录');
    anon.send('list');
    await anon.wait((m) => m.t === 'auth' && anon.msgs.filter((x) => x.t === 'auth').length >= 2);
    anon.ws.close();
    console.log('✓ 玩家登录（无密码）与未登录拦截');

    // ---------- 平台：游戏目录、旧链接 ----------
    const games = (await http('GET', '/api/games', null, sRed)).data;
    assert.ok(games.platform && games.games.some((g) => g.id === 'catan' && g.path === '/catan/' && g.live), '平台应列出卡坦岛');
    assert.deepStrictEqual(games.games.map(g => g.id), ['catan', 'brass', 'cat-time']);
    const health = (await http('GET', '/health')).data;
    assert.ok(health.ok && health.rooms === 0 && health.brassRooms === 0);
    for (const id of ['farm', 'hunt', 'tank', 'dorm']) {
      assert.ok(!Object.hasOwn(health, id === 'farm' ? 'farms' : id + 'Rooms'));
      const oldInvite = await fetch(BASE + '/' + id + '/?room=ABCDE', { redirect: 'manual' });
      assert.strictEqual(oldInvite.status, 302);
      assert.strictEqual(oldInvite.headers.get('location'), '/', '下架游戏的房间号不得转到卡坦岛');
      assert.strictEqual((await fetch(BASE + '/' + id + '/index.html')).status, 404);
      assert.strictEqual((await http('GET', '/api/' + id + '/config', null, sRed)).status, 404);
      await new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${PORT}/${id}/ws`);
        ws.onerror = resolve;
        ws.onopen = () => { ws.close(); reject(new Error(id + ' 仍接受连接')); };
      });
    }
    console.log('✓ 大厅仅展示三款游戏，已下架的页面、接口和联机入口均不可用');
    const solo = games.games.find((g) => g.id === 'cat-time');
    assert.ok(solo && solo.path === '/cat-time/' && solo.live.playing === 0);
    const pathMemory = '/api/cat-time/memory';
    const memory = (token, body) => http(body ? 'POST' : 'GET', pathMemory, body, token);
    assert.strictEqual((await memory()).status, 401);
    assert.strictEqual((await memory(null, { kind: 'play' })).status, 401);
    assert.deepStrictEqual((await memory(sBlue)).data, {});
    for (const bad of [{ kind: '__proto__' }, { kind: 'chin', userId: 2 }, { raw: [0, 1] }])
      assert.strictEqual((await memory(sBlue, bad)).status, 400);
    await Promise.all([memory(sBlue, { kind: 'chin' }), memory(sBlue, { kind: 'chin' })]);
    const preferences = (await memory(sBlue, { kind: 'play' })).data;
    assert.deepStrictEqual(preferences, { chin: 1.71, play: 1 });
    assert.deepStrictEqual((await memory(sRed)).data, {});
    const catClient = await loginWS('猫与时光', sBlue, '/cat-time/ws');
    const catTab = await loginWS('另一个标签页', sBlue, '/cat-time/ws');
    const playing = async () => (await http('GET', '/api/games', null, sRed)).data.games.find(g => g.id === solo.id).live.playing;
    assert.strictEqual(await playing(), 1, '单人游戏按账号统计在线人数');
    catClient.ws.close();
    catTab.ws.close();
    for (let i = 0; i < 50 && await playing(); i++) await sleep(20);
    assert.strictEqual(await playing(), 0);
    const bare = await fetch(BASE + '/cat-time?from=hall', { redirect: 'manual' });
    assert.strictEqual(bare.headers.get('location'), '/cat-time/?from=hall');
    const catPage = await (await fetch(BASE + solo.path)).text();
    assert.ok(catPage.includes('name="mikan-release" content="25"') && catPage.includes('enter.js?v=25.2') && catPage.includes('id="mealPanel"'));
    assert.match(catPage, /id="sound"[^>]*aria-pressed="true"/);
    const assets = ['enter.js', 'game.js', 'cover.png', 'sun.png', 'coat.png', 'mikan.glb', 'mikan-sounds.mp3', 'SOUNDS.txt', 'vendor/three.module.min.js', 'vendor/three.core.min.js', 'vendor/THREE-LICENSE.txt'];
    for (const name of assets) {
      const r = await fetch(BASE + solo.path + name);
      assert.strictEqual(r.status, 200, name);
      const data = Buffer.from(await r.arrayBuffer());
      if (name === 'game.js') assert.ok(data.toString().includes("import('./vendor/three.module.min.js')"));
      if (name.endsWith('.glb')) {
        assert.strictEqual(r.headers.get('content-type'), 'model/gltf-binary');
        assert.strictEqual(r.headers.get('content-encoding'), 'gzip');
        assert.strictEqual(data.toString('ascii', 0, 4), 'glTF');
        assert.strictEqual(data.readUInt32LE(8), data.length);
        const glb = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
        assert.strictEqual(glb.skins[0].joints.length, 31);
        for (const action of ['kick', 'pounce', 'knead', 'curl', 'yawn', 'wash']) assert.ok(glb.animations.some(a => a.name === action));
      } else if (name.endsWith('.mp3')) {
        assert.strictEqual(r.headers.get('content-type'), 'audio/mpeg');
        assert(data.length > 100000 && data.length < 1200000);
        assert(data.toString('ascii', 0, 3) === 'ID3' || (data.readUInt16BE() & 0xffe0) === 0xffe0);
        assert(data.equals(fs.readFileSync(path.join(__dirname, '../public/cat-time', name))));
      } else if (name.endsWith('.txt')) {
        assert(data.toString('utf8').includes(name === 'SOUNDS.txt' ? 'CC0' : 'The MIT License'));
      } else if (name.endsWith('.png')) assert.strictEqual(data.readUInt32BE(), 0x89504e47);
      else assert.match(r.headers.get('content-type'), /javascript/);
    }
    console.log('✓ 猫与时光单人入口、会话、在线人数、录音包、资源与模型');
    assert.strictEqual((await http('GET', '/api/games')).status, 401, '未登录不能看游戏目录');
    const old = await fetch(BASE + '/?room=ABCDE', { redirect: 'manual' });
    assert.strictEqual(old.status, 302);
    assert.strictEqual(old.headers.get('location'), '/catan/?room=ABCDE', '旧邀请链接应跳到卡坦岛');
    const page = await (await fetch(BASE + '/')).text();
    assert.ok(!page.includes('{{PLATFORM_NAME}}'), '平台名称应已替换');
    // 在平台大厅的玩家（小紫）
    const purpleAdd = await http('POST', '/api/admin/users', { usernames: '小紫' }, adm);
    assert.deepStrictEqual(purpleAdd.data.created, ['小紫']);
    const sPurple = (await http('POST', '/api/login', { username: '小紫' })).data.token;
    const hub = await loginWS('大厅', sPurple, '/hub/ws');
    assert.ok(hub.msgs.some((m) => m.t === 'hello'), '平台大厅连接应完成登录');
    console.log('✓ 平台：游戏目录、旧邀请链接跳转、大厅在线');

    // ---------- 建房开局 ----------
    const a = await loginWS('A', sRed);
    a.send('create', { size: 4, targetVP: 5 });
    const code = (await a.wait((m) => m.t === 'room')).d.room.code;
    const b = await loginWS('B', sBlue);
    const g = await loginWS('G', sGreen);
    // ---------- 管理员控制卡坦岛排行榜，个人战绩与其他游戏不受影响 ----------
    const changeRank = (visible, token) => http('PATCH', '/api/admin/catan/leaderboard', { visible }, token);
    const rankState = (visible) => (m) => m.t === 'leaderboardVisibility' && m.d.visible === visible;
    const getRank = () => http('GET', '/api/catan/leaderboard', null, sBlue);
    await a.wait(rankState(true));
    assert.strictEqual((await getRank()).status, 200, '默认显示排行榜');
    assert.strictEqual((await changeRank(false, sRed)).status, 401);
    assert.strictEqual((await changeRank('false', adm)).status, 400);
    assert.strictEqual((await http('GET', '/api/admin/users', null, adm)).data.catanLeaderboardVisible, true);
    assert.deepStrictEqual((await changeRank(false, adm)).data, { visible: false });
    await Promise.all([a.wait(rankState(false)), b.wait(rankState(false))]);
    const hiddenRank = await getRank();
    assert.strictEqual(hiddenRank.status, 403);
    assert.ok(!Object.hasOwn(hiddenRank.data, 'rows'));
    assert.strictEqual((await http('GET', '/api/brass/leaderboard', null, sBlue)).status, 200);
    console.log('✓ 卡坦岛排行榜默认显示、仅管理员可切换、在线同步隐藏、隐藏后接口不返回排名');
    // ---------- 邀请在线玩家 ----------
    a.send('online');
    const ol = (await a.wait((m) => m.t === 'online')).d;
    const blue = ol.find((u) => u.username === '小蓝');
    assert.ok(blue && blue.status === 'idle', '在线列表应包含空闲的小蓝');
    a.send('invite', { userId: blue.id });
    const inv = (await b.wait((m) => m.t === 'invite')).d;
    assert.strictEqual(inv.code, code);
    assert.strictEqual(inv.from, '小红');
    a.send('invite', { userId: blue.id });
    await a.wait((m) => m.t === 'error' && /刚刚邀请过/.test(m.d.msg));
    b.send('inviteReply', { fromUser: inv.fromUser, code, accept: false });
    await a.wait((m) => m.t === 'toast' && /小蓝 暂时不能加入/.test(m.d.msg));
    // 邀请在平台大厅的小紫：大厅也能收到邀请并拒绝
    a.send('online');
    const ol2 = (await a.wait((m) => m.t === 'online' && m.d.some((u) => u.username === '小紫'))).d;
    const purple = ol2.find((u) => u.username === '小紫');
    assert.strictEqual(purple.status, 'idle');
    a.send('invite', { userId: purple.id });
    const inv2 = (await hub.wait((m) => m.t === 'invite')).d;
    hub.send('inviteReply', { game: 'catan', fromUser: inv2.fromUser, code, accept: false });
    await a.wait((m) => m.t === 'toast' && /小紫 暂时不能加入/.test(m.d.msg));
    hub.ws.close();
    console.log('✓ 邀请在线玩家：在线列表、发出邀请、防重复、拒绝通知（含平台大厅）');

    b.send('join', { code: inv.code });
    g.send('join', { code });
    await a.wait((m) => m.t === 'room' && m.d.room.players.length === 3);
    assert.deepStrictEqual(a.state.room.players.map((p) => p.name).sort(), ['小红', '小绿', '小蓝'], '玩家名应为账号名');
    const vr = (await a.wait((m) => m.t === 'voice' && m.d.peers.length === 3)).d;
    assert.ok(vr.peers.every((x) => x.muted && x.uid > 0), '语音：所有人默认静音，并分配了 uid');
    a.send('start');
    await a.wait((m) => m.t === 'room' && m.d.game);
    console.log('✓ 用账号建房、加入、开局，自动进入语音频道（默认静音）');

    // ---------- 主动离开后回到对局，恢复手动操作 ----------
    b.send('leave');
    await b.wait((m) => m.t === 'left');
    await a.wait((m) => m.t === 'room' && m.d.room.players.find((p) => p.name === '小蓝')?.autoBot);
    b.msgs = [];
    b.send('join', { code });
    const back = (await b.wait((m) => m.t === 'room' && m.d.game)).d;
    assert.ok(back.you, '回到对局应是玩家而不是观战者');
    assert.strictEqual(back.room.players.find((p) => p.id === back.you).autoBot, false, '回来后应恢复手动操作');
    assert.ok(back.game.me, '应能看到自己的可操作信息');
    console.log('✓ 主动离开后回到对局，恢复手动操作');

    // ---------- 禁用账号：强制下线并由电脑接管 ----------
    await http('PATCH', `/api/admin/users/${uid('小绿')}`, { enabled: false }, adm);
    await g.wait((m) => m.t === 'kicked');
    await g.closed;
    assert.strictEqual((await http('POST', '/api/login', { username: '小绿' })).status, 403, '禁用后不能登录');
    const g2 = await loginWS('G2', sGreen);
    assert.ok(g2.msgs.some((m) => m.t === 'auth'), '禁用后旧会话失效');
    g2.ws.close();
    users = (await http('GET', '/api/admin/users', null, adm)).data.users;
    assert.strictEqual(users.find((u) => u.username === '小绿').enabled, false);
    await a.wait((m) => m.t === 'room' && m.d.room.players.find((p) => p.name === '小绿')?.autoBot);
    console.log('✓ 禁用账号：强制下线、无法登录、对局由电脑接管');

    // ---------- 重启后续玩 ----------
    await sleep(300);
    const before = a.state.game;
    const snapshot = { turn: before.turn, buildings: Object.keys(before.buildings).length, phase: before.phase };
    a.ws.close();
    b.ws.close();
    await sleep(50);
    await stopServer();
    await startServer();
    assert.deepStrictEqual((await memory(sBlue)).data, preferences, '重启后橘子仍记得这个账号');
    const a2 = await loginWS('A2', sRed);
    assert.ok(a2.msgs.some((m) => m.t === 'hello'), '重启后会话仍然有效');
    await a2.wait(rankState(false));
    assert.strictEqual((await http('GET', '/api/admin/users', null, adm)).data.catanLeaderboardVisible, false);
    assert.strictEqual((await getRank()).status, 403, '重启后保留隐藏设置');
    a2.send('join', { code });
    const restored = (await a2.wait((m) => m.t === 'room' && m.d.game)).d;
    assert.ok(restored.game.board, '恢复后应下发棋盘');
    assert.ok(Object.keys(restored.game.buildings).length >= snapshot.buildings, '建筑应保留');
    assert.strictEqual(restored.room.players.find((p) => p.name === '小红').id, a.state.you, '恢复后仍是原来的座位');
    console.log('✓ 服务器重启后对局恢复，玩家回到原座位');

    // ---------- 打完一局，记录战绩 ----------
    a2.ws.close(); // 所有真人离线，电脑代管直到分出胜负
    const deadline = Date.now() + 60000;
    let me;
    while (Date.now() < deadline) {
      me = (await http('GET', '/api/catan/me', null, sRed)).data;
      if (me.stats.games) break;
      await sleep(300);
    }
    assert.strictEqual(me.stats.games, 1, '排行榜隐藏期间仍然记录战绩');
    assert.strictEqual((await getRank()).status, 403);
    assert.deepStrictEqual((await changeRank(true, adm)).data, { visible: true });
    const lb = (await getRank()).data.rows;
    assert.ok(lb.length >= 1, '重新显示后应能看到隐藏期间的对局');
    assert.strictEqual(me.recent.length, 1);
    assert.strictEqual(me.recent[0].players, 3);
    users = (await http('GET', '/api/admin/users', null, adm)).data.users;
    assert.strictEqual(users.find((u) => u.username === '小绿').games, 1, '被禁用账号的对局也计入战绩');
    assert.ok(!lb.some((r) => r.username === '小绿'), '排行榜不显示被禁用账号');
    console.log(`✓ 战绩记录与排行榜（${me.recent[0].turns} 回合，胜者 ${me.recent[0].winner}）`);

    // ---------- 删除账号：战绩保留名字 ----------
    await http('DELETE', `/api/admin/users/${uid('小蓝')}`, null, adm);
    assert.strictEqual((await http('GET', '/api/catan/me', null, sBlue)).status, 401, '删除后会话失效');
    const after = (await http('GET', '/api/catan/me', null, sRed)).data;
    assert.strictEqual(after.recent.length, 1, '删除其他账号不影响自己的战绩');
    console.log('✓ 删除账号');

    console.log('✅ 端到端测试通过');
  } catch (e) {
    console.error('❌', e);
    process.exitCode = 1;
  } finally {
    if (srv && srv.exitCode === null) srv.kill();
    fs.rmSync(DB_DIR, { recursive: true, force: true });
  }
})();
