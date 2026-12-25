// 动画效果：飞牌、骰子、横幅、粒子、彩带等。
export const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = () => systemReduced.matches || document.documentElement.classList.contains('quiet');
const layer = () => document.getElementById('fx-layer');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function clear() {
  layer().replaceChildren();
  document.querySelector('.confetti')?.remove();
}
systemReduced.addEventListener('change', () => { if (reduced()) clear(); });

export function cardHTML(kind, extraClass = '') {
  if (kind === 'back') return `<div class="card back ${extraClass}"><span>?</span></div>`;
  if (kind.startsWith('dev:')) {
    const t = kind.slice(4);
    return `<div class="card dev dev-${t} ${extraClass}"><svg viewBox="0 0 32 32"><use href="#d-${t}"/></svg></div>`;
  }
  return `<div class="card res res-${kind} ${extraClass}"><svg viewBox="0 0 32 32"><use href="#i-${kind}"/></svg></div>`;
}

function make(html) {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  const n = d.firstChild;
  layer().appendChild(n);
  return n;
}

// 卡牌沿弧线从 a 飞到 b
export function flyCard(kind, a, b, { delay = 0, dur = 750, scale = 0.9 } = {}) {
  if (!a || !b || reduced()) return Promise.resolve();
  const n = make(cardHTML(kind, 'flying'));
  const drift = (Math.random() - .5) * 90;
  const lift = Math.min(135, Math.max(36, Math.hypot(b.x - a.x, b.y - a.y) * .24), (a.y + b.y) / 2 - 25);
  const tilt = Math.sign(b.x - a.x) * 19 + drift * .25;
  // 二次曲线的采样点交给合成器，起飞与入手的方向连续。
  const frames = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const arc = 4 * t * (1 - t);
    const x = a.x + t * (b.x - a.x) + drift * arc;
    const y = a.y + t * (b.y - a.y) - lift * arc;
    const zoom = scale * (.46 + .72 * arc);
    return { transform: `translate(${x - 19}px,${y - 26}px) scale(${zoom}) rotate(${tilt * arc}deg)`,
      opacity: Math.min(1, t * 12, (1 - t) * 9) };
  });
  const anim = n.animate(frames, { duration: dur, delay, easing: 'cubic-bezier(.24,.36,.45,1)', fill: 'both' });
  return anim.finished.then(() => n.remove()).catch(() => n.remove());
}

export function floatText(p, text, color = '#fff', { delay = 0, size = 18 } = {}) {
  if (!p || reduced()) return;
  const n = make(`<div class="float-text" style="color:${color};font-size:${size}px"></div>`);
  n.textContent = text;
  n.animate(
    [
      { transform: `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(.6)`, opacity: 0 },
      { transform: `translate(${p.x}px,${p.y - 20}px) translate(-50%,-50%) scale(1.1)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${p.x}px,${p.y - 60}px) translate(-50%,-50%) scale(1)`, opacity: 0 },
    ],
    { duration: 1180, delay, easing: 'ease-out', fill: 'both' }
  ).finished.then(() => n.remove());
}

// 粒子迸发（建造时的木屑/尘土，城市的金光）
export function burst(p, color = '#f5d26b', n = 14, { spread = 60, size = 6, dur = 700 } = {}) {
  if (!p || reduced()) return;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
    const d = spread * (0.5 + Math.random() * 0.7);
    const s = size * (0.5 + Math.random());
    const node = make(`<div class="particle ${i % 3 ? '' : 'spark'}" style="width:${s}px;height:${s}px;background:${i % 3 ? color : '#fff2a7'}"></div>`);
    node
      .animate(
        [
          { transform: `translate(${p.x}px,${p.y}px) scale(1)`, opacity: 1 },
          { transform: `translate(${p.x + Math.cos(a) * d * .78}px,${p.y + Math.sin(a) * d * .72 - 12}px) scale(1.15) rotate(55deg)`, opacity: .94, offset: .52 },
          { transform: `translate(${p.x + Math.cos(a) * d}px,${p.y + Math.sin(a) * d + 20}px) scale(.2) rotate(110deg)`, opacity: 0 },
        ],
        { duration: dur * (0.7 + Math.random() * 0.6), easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }
      )
      .finished.then(() => node.remove());
  }
}

export function ripple(p, color = '#fff') {
  if (!p || reduced()) return;
  const n = make(`<div class="ripple" style="border-color:${color}"></div>`);
  n.style.left = `${p.x}px`;
  n.style.top = `${p.y}px`;
  setTimeout(() => n.remove(), 900);
}

// 3D 骰子
const FACE_ROT = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
const PIPS = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
export function dieFace(value) {
  return `<span class="face f${value}">${PIPS[value].map(n => `<i class="p${n}"></i>`).join('')}</span>`;
}

function toss(die, value, direction, duration) {
  const [rx, ry] = FACE_ROT[value];
  const spin = 1 + Math.random() * .55;
  // 两次碰撞后的弹高按比例衰减，结束时正面由服务器点数决定。
  const frames = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const [start, end, height] = t <= .55 ? [0, .55, 92] : t <= .85 ? [.55, .85, 24] : [.85, 1, 5];
    const phase = (t - start) / (end - start);
    const z = 4 * height * phase * (1 - phase);
    const remaining = (1 - t) ** 1.65;
    const x = direction * 70 * remaining;
    const y = 78 * remaining - z;
    return {
      transform: `translate(${x}px,${y}px) rotateZ(${direction * (6 + remaining * 80)}deg) rotateX(${rx - 470 * spin * remaining}deg) rotateY(${ry + direction * 360 * remaining}deg)`,
    };
  });
  die.animate(frames, { duration, fill: 'both' });
}

export async function rollDice(d1, d2, anchor) {
  layer().querySelector('.dice-stage')?.remove();
  if (reduced() || !anchor) return;
  const die = `<div class="die">${[1,2,3,4,5,6].map(dieFace).join('')}</div>`;
  const box = make(`<div class="dice-stage">${die}${die}<b>${d1 + d2}</b></div>`);
  box.style.left = anchor.x + 'px';
  box.style.top = anchor.y + 'px';
  // 透明度只能加在外层，给立方体本身做淡入会把六个面压平。
  box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100 });
  const dice = box.querySelectorAll('.die');
  toss(dice[0], d1, -1, 770);
  toss(dice[1], d2, 1, 850);
  await wait(850);
  box.classList.add('landed', d1 + d2 === 7 ? 'seven' : 'normal');
  // 落地即交还操作权。收回骰子和资源结算可同步播放。
  setTimeout(() => {
    const dest = center(document.getElementById('dice-mini'));
    if (!dest || !box.isConnected || reduced()) return box.remove();
    box.animate([{ opacity: 1, transform: 'translate(-50%,-50%) scale(1)' },
      { opacity: .1, transform: `translate(-50%,-50%) translate(${dest.x - anchor.x}px,${dest.y - anchor.y}px) scale(.2)` }],
      { duration: 340, easing: 'ease-in', fill: 'forwards' }).finished.then(() => box.remove());
  }, 420);
}

export function banner(title, sub = '', color = '#e0a93b', { big = false } = {}) {
  if (reduced()) return;
  layer().querySelector('.banner')?.remove();
  const n = make(`<div class="banner ${big ? 'big' : ''}" style="--c:${color}"><b></b><span></span></div>`);
  n.querySelector('b').textContent = title;
  n.querySelector('span').textContent = sub;
  const board = document.getElementById('board-wrap').getBoundingClientRect();
  n.style.left = board.left + board.width / 2 + 'px';
  n.style.top = board.top + Math.min(100, board.height * .22) + 'px';
  n.style.maxWidth = board.width - 16 + 'px';
  setTimeout(() => n.remove(), big ? 1600 : 1250);
}

export function showcase(cardType, title, sub) {
  if (reduced()) return;
  layer().querySelector('.showcase')?.remove();
  const n = make(`<div class="showcase"><div class="sc-inner">${cardHTML('dev:' + cardType, 'huge')}<b></b><span></span></div></div>`);
  n.querySelector('b').textContent = title;
  n.querySelector('span').textContent = sub;
  setTimeout(() => n.remove(), 2100);
}

export function shake(elm = document.getElementById('board-wrap')) {
  if (reduced() || !elm) return;
  elm.animate(
    [
      { transform: 'translate(0,0)' },
      { transform: 'translate(-6px,3px)' },
      { transform: 'translate(5px,-4px)' },
      { transform: 'translate(-4px,-2px)' },
      { transform: 'translate(3px,3px)' },
      { transform: 'translate(0,0)' },
    ],
    { duration: 450 }
  );
}

export function confetti(colors = ['#e53935', '#1e88e5', '#fb8c00', '#43a047', '#f5d26b', '#8e24aa']) {
  if (reduced()) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  c.width = innerWidth;
  c.height = innerHeight;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  const parts = Array.from({ length: 220 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200,
    y: innerHeight * 0.45,
    vx: (Math.random() - 0.5) * 18,
    vy: -Math.random() * 18 - 6,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    w: 6 + Math.random() * 6,
    h: 8 + Math.random() * 8,
    col: colors[Math.floor(Math.random() * colors.length)],
  }));
  let frames = 0;
  const tick = () => {
    if (!c.isConnected) return;
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of parts) {
      p.vy += 0.35;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)));
      ctx.restore();
    }
    if (++frames < 260) requestAnimationFrame(tick);
    else c.remove();
  };
  tick();
}

export function pulse(elm, cls = 'pulse') {
  if (!elm) return;
  elm.classList.remove(cls);
  void elm.offsetWidth;
  elm.classList.add(cls);
}

export function center(elm) {
  if (!elm) return null;
  const r = elm.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export { wait };
