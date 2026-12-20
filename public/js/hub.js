// 平台大厅：登录、选择游戏、在线状态、接收游戏邀请。
import { getSession, setSession, takeHashSession, api, upgradeToHttps, safeNext, wsUrl } from './session.js';
import { initFullscreen } from './fullscreen.js';

initFullscreen();

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const params = new URLSearchParams(location.search);
// 旧版邀请链接
if (params.get('room')) location.replace('/catan/?room=' + encodeURIComponent(params.get('room')));
const next = safeNext(params.get('next'));

takeHashSession();
upgradeToHttps();

let user = null;
let ws = null;
let retry = 0;
let pollTimer = null;

// 本地备用的游戏目录（未登录时也能展示柜子里有什么）
const PREVIEW = [
  { id: 'catan', name: '卡坦岛', tagline: '在小岛上开拓、交易、建造，率先拿到胜利分', players: '2–8 人', minutes: '约 60 分钟' },
  { id: 'dorm', name: '猛鬼宿舍', tagline: '熄灯后猛鬼出没。躺平发育、造塔守门，活到天亮', players: '1–8 人', minutes: '约 10 分钟' },
  { id: 'brass', name: '工业革命：伯明翰', tagline: '运河与铁路的时代：建工厂、修线路、卖货物，成为伯明翰的工业大亨', players: '2–4 人', minutes: '约 60–120 分钟' },
  { id: 'farm', name: '青野牧歌', tagline: '在风吹过的原野上开荒种地、养鸡放牛、钓鱼采集，和朋友一起经营一座农场', players: '1–8 人', minutes: '随时进出' },
  { id: 'hunt', name: '雾夜追猎', tagline: '一名追猎者，四名求生者。修好发报机、打开大门，在雾里逃出生天', players: '1–5 人', minutes: '约 6 分钟' },
  { id: 'tank', name: '坦克大战：铁线防卫', tagline: '驾驶装甲战车，和队友守住信标，击退三波敌方坦克', players: '1–4 人', minutes: '约 4 分钟' },
  { id: 'cat-time', name: '猫与时光', tagline: '在窗边陪橘子晒太阳、玩逗猫棒，摸到它眯起眼睛踩奶', players: '1 人', minutes: '随时进出' },
];

// ---------------- 盒盖插画 ----------------
// 卡坦岛：用固定种子画一座 19 块的小岛
function catanArt() {
  const colors = ['#3f8a47', '#d98a58', '#a6d468', '#f0cf62', '#9aa3ae', '#3f8a47', '#a6d468', '#f0cf62', '#d98a58', '#e8d4a0', '#9aa3ae', '#3f8a47', '#f0cf62', '#a6d468', '#d98a58', '#3f8a47', '#f0cf62', '#9aa3ae', '#a6d468'];
  const rows = [3, 4, 5, 4, 3];
  const R = 15;
  const W = Math.sqrt(3) * R;
  let i = 0;
  let hexes = '';
  rows.forEach((n, r) => {
    for (let c = 0; c < n; c++) {
      const x = 160 + (c - (n - 1) / 2) * W;
      const y = 100 + (r - 2) * R * 1.5;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 180) * (60 * k - 90);
        pts.push(`${(x + (R - 0.6) * Math.cos(a)).toFixed(1)},${(y + (R - 0.6) * Math.sin(a)).toFixed(1)}`);
      }
      hexes += `<polygon points="${pts.join(' ')}" fill="${colors[i++]}" stroke="rgba(40,25,10,.55)" stroke-width="1.2"/>`;
    }
  });
  return `<svg viewBox="0 0 320 200" aria-hidden="true">
    <ellipse cx="160" cy="104" rx="104" ry="86" fill="#e7cf94" opacity=".9"/>
    ${hexes}
    <circle cx="160" cy="100" r="5.5" fill="#f6ecd2" stroke="#7a5531"/>
  </svg>`;
}
// 猛鬼宿舍：熄灯后的走廊，尽头一只发光的眼睛
function dormArt() {
  let doors = '';
  for (let i = 0; i < 4; i++) {
    const x = 34 + i * 70;
    doors += `<rect x="${x}" y="40" width="34" height="58" rx="2" fill="#1d1416" stroke="#3b2328" stroke-width="2"/>
      <rect x="${x + 4}" y="46" width="26" height="14" fill="${i === 2 ? '#d8c27a' : '#120c0d'}" opacity="${i === 2 ? 0.55 : 1}"/>
      <circle cx="${x + 28}" cy="72" r="2" fill="#6d5b4a"/>`;
  }
  return `<svg viewBox="0 0 320 200" aria-hidden="true">
    <defs>
      <radialGradient id="dorm-eye" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd0d0"/><stop offset=".35" stop-color="#e0262c"/><stop offset="1" stop-color="#e0262c" stop-opacity="0"/></radialGradient>
      <linearGradient id="dorm-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a1d"/><stop offset="1" stop-color="#0a0607"/></linearGradient>
    </defs>
    <rect x="0" y="100" width="320" height="100" fill="url(#dorm-floor)"/>
    ${doors}
    <path d="M0 100 H320" stroke="#4a2c31" stroke-width="2"/>
    <g opacity=".9"><path d="M210 190 C200 150 214 118 236 112 C258 118 272 150 262 190 C252 182 246 192 236 184 C226 192 220 182 210 190 Z" fill="#d9d4cf" opacity=".18"/>
      <circle cx="228" cy="134" r="9" fill="url(#dorm-eye)"/><circle cx="246" cy="134" r="9" fill="url(#dorm-eye)"/></g>
    <path d="M60 170 l6 -3 l-2 8 l9 -5 M150 186 l8 -2 l-3 6" stroke="#7a1218" stroke-width="2" fill="none" opacity=".7"/>
  </svg>`;
}
// 工业革命：黄昏的工业城，烟囱、运河与铁路桥上的蒸汽机车
function brassArt() {
  const stacks = [
    [38, 92, 9, 56], [64, 104, 7, 44], [118, 80, 10, 70], [214, 96, 8, 52], [262, 86, 11, 62], [292, 108, 7, 40],
  ];
  let chim = '';
  let smoke = '';
  stacks.forEach(([x, y, w, h], i) => {
    chim += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#241712"/><rect x="${x - 2}" y="${y}" width="${w + 4}" height="4" fill="#241712"/>`;
    smoke += `<g class="smk" style="animation-delay:${(i * 0.7).toFixed(1)}s"><circle cx="${x + w / 2}" cy="${y - 8}" r="${6 + (i % 3) * 2}" fill="#8a7b70" opacity=".55"/><circle cx="${x + w / 2 + 8}" cy="${y - 20}" r="${8 + (i % 2) * 3}" fill="#9d8d80" opacity=".4"/><circle cx="${x + w / 2 + 18}" cy="${y - 34}" r="11" fill="#b0a194" opacity=".25"/></g>`;
  });
  return `<svg viewBox="0 0 320 200" aria-hidden="true">
    <defs>
      <linearGradient id="brass-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a3a"/><stop offset=".55" stop-color="#b8643a"/><stop offset="1" stop-color="#f0b35a"/></linearGradient>
      <linearGradient id="brass-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4a52"/><stop offset="1" stop-color="#1f1a22"/></linearGradient>
    </defs>
    <rect width="320" height="200" fill="url(#brass-sky)"/>
    <circle cx="250" cy="120" r="26" fill="#ffd38a" opacity=".55"/>
    ${smoke}
    <path d="M0 150 V118 L20 108 V150 Z M70 150 V112 H110 V150 Z M132 150 V100 L152 88 L172 100 V150 Z M180 150 V116 H230 V150 Z M236 150 V104 L256 94 L276 104 V150 Z M282 150 V120 H320 V150 Z" fill="#2c1c15"/>
    ${chim}
    <g fill="#ffcf6b" opacity=".85"><rect x="84" y="124" width="5" height="7"/><rect x="96" y="124" width="5" height="7"/><rect x="190" y="126" width="5" height="7"/><rect x="204" y="126" width="5" height="7"/><rect x="146" y="112" width="5" height="8"/><rect x="250" y="116" width="5" height="7"/></g>
    <rect y="150" width="320" height="50" fill="url(#brass-water)"/>
    <path d="M0 160 Q40 156 80 160 T160 160 T240 160 T320 160" stroke="#f0b35a" stroke-width="1.2" fill="none" opacity=".45"/>
    <path d="M0 172 Q50 168 100 172 T200 172 T320 172" stroke="#f0b35a" stroke-width="1" fill="none" opacity=".25"/>
    <g fill="#1a110d"><path d="M20 150 H300 V146 H20 Z"/><path d="M60 150 a28 26 0 0 1 56 0 Z M150 150 a28 26 0 0 1 56 0 Z" fill="#3a2a26" opacity=".0"/></g>
    <g class="train"><rect x="196" y="132" width="34" height="13" rx="2" fill="#1a110d"/><rect x="222" y="122" width="10" height="12" fill="#1a110d"/><rect x="200" y="126" width="6" height="8" fill="#1a110d"/><circle cx="204" cy="147" r="4" fill="#1a110d"/><circle cx="216" cy="147" r="4" fill="#1a110d"/><circle cx="228" cy="147" r="4" fill="#1a110d"/><rect x="236" y="134" width="26" height="11" rx="1" fill="#1a110d"/><circle cx="203" cy="118" r="5" fill="#d8cfc4" opacity=".6"/><circle cx="194" cy="110" r="7" fill="#d8cfc4" opacity=".4"/></g>
    <path d="M30 186 l24 -4 l6 4 l-24 4 Z" fill="#6a3d22"/>
  </svg>`;
}
// 青野牧歌：晴空、大朵积云、绿色山坡上的红顶小屋和一片田
function farmArt() {
  let rows = '';
  for (let i = 0; i < 6; i++) rows += `<path d="M${40 + i * 18} 200 L${118 + i * 10} 150" stroke="#7a5234" stroke-width="5" opacity=".55"/>`;
  let sprouts = '';
  for (let i = 0; i < 14; i++) sprouts += `<circle cx="${70 + (i % 7) * 13 + Math.floor(i / 7) * 6}" cy="${170 + Math.floor(i / 7) * 12 - (i % 7) * 3}" r="3.2" fill="#8fd05a"/>`;
  return `<svg viewBox="0 0 320 200" aria-hidden="true">
    <defs>
      <linearGradient id="farm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f8ad8"/><stop offset=".7" stop-color="#bfe0f2"/></linearGradient>
      <linearGradient id="farm-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ccf62"/><stop offset="1" stop-color="#6aa848"/></linearGradient>
    </defs>
    <rect width="320" height="200" fill="url(#farm-sky)"/>
    <g fill="#fff" class="fcloud"><circle cx="220" cy="62" r="26"/><circle cx="248" cy="52" r="32"/><circle cx="278" cy="66" r="22"/><ellipse cx="250" cy="80" rx="52" ry="12" fill="#e2e8f4"/></g>
    <path d="M0 120 L60 92 L110 108 L170 80 L230 104 L320 86 V200 H0 Z" fill="#8fa9c4" opacity=".8"/>
    <path d="M0 150 C80 118 160 128 230 136 C270 140 300 132 320 128 V200 H0 Z" fill="url(#farm-hill)"/>
    <path d="M30 200 L120 146 L190 150 L170 200 Z" fill="#9a6a44"/>
    ${rows}${sprouts}
    <g transform="translate(222 108)"><rect x="0" y="16" width="44" height="28" fill="#f4e6c8"/><path d="M-6 18 L22 -2 L50 18 Z" fill="#cf6a45"/><rect x="18" y="26" width="9" height="18" fill="#8a5a34"/><rect x="5" y="24" width="8" height="7" fill="#f7d58a"/><rect x="31" y="24" width="8" height="7" fill="#f7d58a"/><rect x="33" y="0" width="5" height="10" fill="#a8988a"/></g>
    <g fill="#4f8a3f"><circle cx="290" cy="128" r="16"/><circle cx="302" cy="120" r="12" fill="#6fae4c"/><rect x="288" y="138" width="4" height="12" fill="#7a5538"/></g>
    <g class="fgrass" stroke="#5a9a3c" stroke-width="2.5" stroke-linecap="round" fill="none"><path d="M200 196 q3 -14 -2 -24"/><path d="M210 198 q0 -16 6 -26"/><path d="M290 196 q-3 -14 2 -22"/></g>
  </svg>`;
}
// 雾夜追猎：雾里的月亮、马戏团大篷的剪影、一盏发报机的灯，远处一双眼睛
function huntArt() {
  return `<svg viewBox="0 0 320 200" aria-hidden="true">
    <defs>
      <linearGradient id="hunt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1420"/><stop offset=".6" stop-color="#24364a"/><stop offset="1" stop-color="#4a5c66"/></linearGradient>
      <radialGradient id="hunt-moon" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f4f0dc"/><stop offset=".3" stop-color="#d8dcc8" stop-opacity=".7"/><stop offset="1" stop-color="#9ab0b8" stop-opacity="0"/></radialGradient>
      <radialGradient id="hunt-lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe6a0"/><stop offset=".4" stop-color="#f0b040" stop-opacity=".5"/><stop offset="1" stop-color="#f0b040" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="320" height="200" fill="url(#hunt-sky)"/>
    <circle cx="236" cy="54" r="58" fill="url(#hunt-moon)"/><circle cx="236" cy="54" r="20" fill="#f1eeda"/>
    <g fill="#141c26"><path d="M20 150 L78 78 L136 150 Z"/><path d="M76 80 l2 -22 l2 22 Z"/><path d="M78 58 l14 5 l-14 5 Z" fill="#7a2c34"/>
      <path d="M150 150 L176 112 L202 150 Z" opacity=".8"/><rect x="262" y="96" width="5" height="60"/><path d="M250 100 h30 v4 h-30 Z"/></g>
    <path d="M0 150 C80 140 200 146 320 138 V200 H0 Z" fill="#0c1218"/>
    <g class="hfog" fill="#b8c8cc" opacity=".16"><ellipse cx="90" cy="150" rx="120" ry="14"/><ellipse cx="250" cy="162" rx="110" ry="12"/></g>
    <g transform="translate(118 150)"><rect x="-9" y="-12" width="18" height="12" fill="#3a2a1c"/><rect x="-1" y="-40" width="2" height="28" fill="#6a5a3a"/><circle cx="0" cy="-42" r="14" fill="url(#hunt-lamp)" class="hlamp"/><circle cx="0" cy="-42" r="3" fill="#ffe9a8"/></g>
    <g transform="translate(96 150)" fill="#0a0e14"><circle cx="0" cy="-22" r="6"/><path d="M-5 -16 h10 l2 16 h-14 Z"/></g>
    <g class="heyes" fill="#ff5a3a"><circle cx="286" cy="118" r="2.2"/><circle cx="296" cy="118" r="2.2"/></g>
    <path d="M276 150 q4 -40 16 -44 q12 4 14 44 Z" fill="#0a0e14"/>
  </svg>`;
}
const ART = {
  catan: catanArt, dorm: dormArt, brass: brassArt, farm: farmArt, hunt: huntArt,
  'cat-time': () => '<img src="/cat-time/cover.png" width="704" height="440" alt="" loading="lazy">',
  tank: () => '<img src="/tank/art/iron-line.jpg" alt="" loading="lazy">',
};

function boxHTML(g, { preview = false } = {}) {
  const live = g.live || {};
  const status = [];
  if (live.open) status.push(`${live.open} ${live.openLabel || '个房间等人加入'}`);
  if (live.playing) status.push(`${live.playing} 人正在玩`);
  if (g.id === 'cat-time' && !live.playing) status.push('橘子正在窗边等你');
  const st = live.stats;
  const mine = live.mineText || (st && st.games ? `你玩过 ${st.games} 局，赢了 ${st.wins} 局` : '你还没有玩过');
  const href = live.myRoom ? `${g.path}?room=${encodeURIComponent(live.myRoom)}` : g.path;
  return `<li class="box box-${esc(g.id)} ${preview ? '' : 'playable'}">
    <div class="box-art">${(ART[g.id] || (() => ''))()}<h3 class="box-title">${esc(g.name)}</h3>${live.myRoom ? '<span class="live-badge">你的对局进行中</span>' : ''}</div>
    <div class="box-body">
      <p class="tagline">${esc(g.tagline)}</p>
      <p class="meta">${esc(g.players)}，${esc(g.minutes)}${g.features ? '。' + g.features.map(esc).join('，') : ''}</p>
      <p class="status">${status.length ? status.join('，') : '现在没有人在玩，开一局吧'}</p>
      <p class="mine">${mine}</p>
      ${preview ? '' : `<a class="btn primary" href="${esc(href)}">${live.myRoom ? '回到对局' : '进入'}</a>`}
    </div>
  </li>`;
}

const EMPTY_BOX = `<li class="box empty"><div><b>下一款游戏</b>正在准备中</div></li>`;

// ---------------- 视图 ----------------
function show(view) {
  document.body.dataset.state = view;
  $('#view-login').hidden = view !== 'login';
  $('#view-hall').hidden = view !== 'hall';
}

function showLogin(notice) {
  user = null;
  clearInterval(pollTimer);
  if (ws) {
    ws.onclose = null;
    ws.close();
    ws = null;
  }
  $('#shelf-preview').innerHTML = PREVIEW.map((g) => boxHTML(g, { preview: true })).join('') + EMPTY_BOX;
  try {
    notice = notice || sessionStorage.getItem('hub.notice');
    sessionStorage.removeItem('hub.notice');
  } catch {}
  const err = $('#login-error');
  err.textContent = notice || '';
  err.hidden = !notice;
  try {
    const last = localStorage.getItem('hub.lastUser');
    if (last && !$('#login-name').value) $('#login-name').value = last;
  } catch {}
  show('login');
  setTimeout(() => $('#login-name').focus(), 30);
}

function greeting(name) {
  const h = new Date().getHours();
  const when = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  const ask = h >= 18 || h < 5 ? '今晚玩点什么？' : '想玩点什么？';
  return `${when}，${esc(name)}。${ask}`;
}

async function loadHall() {
  try {
    const d = await api('/api/games');
    $('#online').innerHTML = `<span class="dot"></span>现在 ${d.online} 人在线`;
    $('#shelf').innerHTML = d.games.map((g) => boxHTML(g)).join('') + EMPTY_BOX;
  } catch (e) {
    if (e.status === 401) return showLogin('登录已过期，请重新进门');
  }
}

async function enterHall(u) {
  user = u;
  if (next) return location.replace(next);
  $('#greet').innerHTML = greeting(u.username);
  show('hall');
  await loadHall();
  clearInterval(pollTimer);
  pollTimer = setInterval(loadHall, 15000);
  connect();
}

// ---------------- 在线与邀请 ----------------
function connect() {
  if (!user) return;
  ws = new WebSocket(wsUrl('/hub/ws'));
  ws.onopen = () => {
    retry = 0;
    ws.send(JSON.stringify({ t: 'hello', d: { session: getSession() } }));
  };
  ws.onmessage = (ev) => {
    let m;
    try {
      m = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (m.t === 'hello') loadHall();
    else if (m.t === 'invite') showInvite(m.d);
    else if (m.t === 'kicked') {
      setSession(null);
      showLogin(m.d.reason);
    } else if (m.t === 'auth') {
      setSession(null);
      showLogin('登录已过期，请重新进门');
    }
  };
  ws.onclose = () => {
    ws = null;
    if (user) setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
  };
}

function send(t, d) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t, d }));
}

function chime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    [784, 1175].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.12;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1);
    });
  } catch {}
}

function showInvite(d) {
  const root = $('#invite-root');
  for (const el of root.querySelectorAll('.invite-card')) if (el.dataset.code === d.code) el.remove();
  const card = document.createElement('div');
  card.className = 'invite-card';
  card.dataset.code = d.code;
  const gameName = d.gameName || '卡坦岛';
  const path = d.path || '/catan/';
  card.innerHTML = `<div><b>${esc(d.from)}</b> 邀请你玩${esc(gameName)}「${esc(d.title)}」<small>${esc(d.detail || `${d.size} 人地图`)}，已有 ${d.players} / ${d.max} 人</small></div>
    <div class="ic-btns"><button class="btn ghost ic-no">忽略</button><button class="btn primary ic-yes">加入</button></div><i class="ic-timer"></i>`;
  root.prepend(card);
  while (root.children.length > 3) root.lastChild.remove();
  const timer = setTimeout(() => decline(), 60000);
  function decline() {
    clearTimeout(timer);
    send('inviteReply', { game: d.game || 'catan', fromUser: d.fromUser, code: d.code, accept: false });
    card.remove();
  }
  card.querySelector('.ic-yes').onclick = () => {
    clearTimeout(timer);
    location.href = path + '?room=' + encodeURIComponent(d.code);
  };
  card.querySelector('.ic-no').onclick = decline;
  chime();
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(`${d.from} 邀请你玩${gameName}`);
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  $('#toast-root').appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// ---------------- 事件 ----------------
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('#login-name').value.trim();
  const err = $('#login-error');
  if (!username) return;
  $('#btn-login').disabled = true;
  err.hidden = true;
  try {
    const r = await api('/api/login', { method: 'POST', body: { username } });
    setSession(r.token);
    try {
      localStorage.setItem('hub.lastUser', r.user.username);
    } catch {}
    await enterHall(r.user);
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    $('#btn-login').disabled = false;
  }
});

$('#btn-logout').addEventListener('click', async () => {
  try {
    await api('/api/logout', { method: 'POST' });
  } catch {}
  setSession(null);
  showLogin();
  toast('已退出登录');
});

// ---------------- 启动 ----------------
(async () => {
  if (!getSession()) return showLogin();
  try {
    const d = await api('/api/session');
    await enterHall(d.user);
  } catch (e) {
    if (e.status === 401) setSession(null);
    showLogin(e.status === 401 ? null : '暂时连不上服务器，请稍后刷新');
  }
})();
