// 棋盘 SVG 渲染：地形、数字、港口、道路、建筑、强盗、可点击热点，以及平移/缩放。
import { S, el, drawCoast, drawLandscape, drawPort, drawBandit, drawBuilding } from './art.js';
export { S, el };

export const RES_LIST = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
export const RES_NAME = { wood: '木材', brick: '砖块', sheep: '羊毛', wheat: '小麦', ore: '矿石', any: '任意' };
export const TERRAIN_NAME = { forest: '森林', hills: '丘陵', pasture: '牧场', fields: '麦田', mountains: '山脉', desert: '沙漠' };
const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

function hexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 90);
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

// 路与建筑的 DOM 只在落子或升级时改变。联机状态刷新不打断正在播放的动画。
function layRoad(parent, edge, vertices, source, color, fresh) {
  const [a, b] = (source ? edge.v : edge.v.slice().reverse()).map(i => vertices[i]);
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const outer = el('g', { transform: `translate(${a.x * S},${a.y * S}) rotate(${angle})`, 'data-edge': edge.id }, parent);
  const road = el('g', { class: 'road' + (fresh ? ' fresh' : '') }, outer);
  el('rect', { x: 5, y: -5.6, width: 50, height: 12, rx: 3, fill: '#3e251b', class: 'road-rim' }, road);
  el('rect', { x: 6.5, y: -4.4, width: 47, height: 8.6, rx: 2, fill: color }, road);
  el('path', { d: 'M8-2.8H52', stroke: '#ffffff8c', 'stroke-width': 1.6 }, road);
  el('path', { d: 'M8 3H52', stroke: '#36140666', 'stroke-width': 2.4 }, road);
  return outer;
}

export class BoardView {
  constructor(svg, handlers = {}) {
    this.svg = svg;
    this.handlers = handlers; // { vertex(id), edge(id), tile(id) }
    this.board = null;
    this.vb = { x: 0, y: 0, w: 100, h: 100 };
    this.home = null;
    this.layers = {};
    this.roads = new Map();
    this.buildings = new Map();
    if (handlers.vertex) this.setupPanZoom();
    new ResizeObserver(() => {
      if (this.svg.clientWidth && !this.panned) this.fit();
    }).observe(svg);
  }

  setBoard(board, animateIntro = true) {
    this.board = board;
    const svg = this.svg;
    svg.replaceChildren();
    svg.classList.toggle('entering', animateIntro);
    clearTimeout(this.introTimer);
    if (animateIntro) this.introTimer = setTimeout(() => svg.classList.remove('entering'), 1100);
    this.buildings.clear();
    this.roads.clear();
    this.prevRobber = null;
    this.selected = null;
    for (const n of ['shore', 'tiles', 'ports', 'tokens', 'roads', 'buildings', 'robber', 'hot']) {
      this.layers[n] = el('g', { class: `layer layer-${n}` }, svg);
    }
    const xs = board.vertices.map(v => Math.abs(v.x * S));
    const ys = board.vertices.map(v => Math.abs(v.y * S));
    const halfW = Math.max(...xs.map(x => x + 24), ...board.ports.map(p => Math.abs(p.x * S) + 29));
    const halfH = Math.max(...ys.map(y => y + 25), ...board.ports.map(p => Math.abs(p.y * S) + 29));
    this.home = { x: -halfW, y: -halfH, w: halfW * 2, h: halfH * 2 };
    this.fit();
    drawCoast(this.layers.shore, board);

    const variants = {};
    for (const t of board.tiles) {
      const pos = { transform: `translate(${t.x * S},${t.y * S})` };
      const delay = Math.round(Math.hypot(t.x, t.y) * 350 / board.size);
      const outer = el('g', pos, this.layers.tiles);
      const g = el('g', { class: `tile t-${t.terrain}`, 'data-tile': t.id, style: `--delay:${delay}ms` }, outer);
      const pts = hexPoints(0, 0, S - .6);
      el('polygon', { points: pts, fill: `url(#g-${t.terrain})`, stroke: '#875935', 'stroke-width': 1.4 }, g);
      const variant = variants[t.terrain] || 0;
      variants[t.terrain] = variant + 1;
      drawLandscape(g, t.terrain, variant);
      el('polygon', { points: hexPoints(0, 0, S - 2), class: 'hex-edge', fill: 'none', stroke: 'url(#g-rim)', 'stroke-width': 1.6 }, g);
      el('polygon', { points: hexPoints(0, 0, S - 4), class: 'lit' }, g);
      t._g = g;
      if (t.number) {
        const tok = el('g', { ...pos, style: `--delay:${delay + 230}ms`, class: 'token-drop' }, this.layers.tokens);
        const inner = el('g', { class: `token${t.number === 6 || t.number === 8 ? ' red' : ''}`, 'data-num': t.number }, tok);
        el('circle', { r: 19.8, cy: 2.6, fill: '#46241988' }, inner);
        el('circle', { r: 19, cy: .6, fill: '#aa6c39', stroke: '#54311f', 'stroke-width': 1.1 }, inner);
        el('circle', { r: 18, cy: -.6, fill: 'url(#g-token)', stroke: '#fff5cb', 'stroke-width': .9 }, inner);
        el('circle', { r: 16.3, cy: -.6, stroke: '#ae713888', fill: 'none', 'stroke-width': .8 }, inner);
        el('text', { y: 5, class: 'num', text: t.number }, inner);
        const n = PIPS[t.number];
        for (let i = 0; i < n; i++) el('circle', { cx: (i - (n - 1) / 2) * 4.1, cy: 10.5, r: 1.45, class: 'pip' }, inner);
        t._tok = inner;
      }
    }
    for (const p of board.ports) {
      const pier = drawPort(this.layers.ports, board, p, 400 + p.id * 19);
      el('title', { text: p.type === 'any' ? '任意资源 3 换 1' : RES_NAME[p.type] + ' 2 换 1' }, pier);
    }
    this.robberEl = drawBandit(this.layers.robber);
  }

  update(game, opts = {}) {
    if (!this.board) return;
    const B = this.board;
    const colors = Object.fromEntries(game.players.map(p => [p.id, p.color]));
    for (const [id, owner] of Object.entries(game.roads)) {
      if (!this.roads.has(id)) {
        const e = B.edges[id];
        const v = B.vertices[e.v[0]];
        const fromA = game.buildings[v.id]?.owner === owner || v.edges.some(i => i !== e.id && game.roads[i] === owner);
        this.roads.set(id, layRoad(this.layers.roads, e, B.vertices, fromA, colors[owner], opts.animate));
      }
      this.roads.get(id).classList.toggle('longest', game.longestRoad === owner);
    }
    for (const [id, piece] of Object.entries(game.buildings)) {
      const v = B.vertices[id];
      const prev = this.buildings.get(id);
      if (prev && prev.dataset.type === piece.type) continue;
      prev?.remove();
      const base = el('g', { transform: `translate(${v.x * S},${v.y * S})`, 'data-type': piece.type }, this.layers.buildings);
      const g = el('g', { class: `bld ${piece.type}${opts.animate ? ' fresh' : ''}`, 'data-vertex': id }, base);
      drawBuilding(g, piece.type, colors[piece.owner]);
      this.buildings.set(id, base);
    }

    // 在有数字的地块挪到筹码右侧，玩家仍可查看被封锁的点数。
    if (this.prevRobber !== game.robber) {
      const t = B.tiles[game.robber];
      this.robberEl.classList.remove('jump');
      if (this.prevRobber !== null && opts.animate) {
        void this.robberEl.getBoundingClientRect();
        this.robberEl.classList.add('jump');
      }
      this.robberEl.style.transform = `translate(${t.x * S + (t.number ? 30 : 0)}px,${t.y * S + 2}px)`;
      for (const tile of B.tiles) {
        tile._g.classList.toggle('robbed', tile.id === t.id);
        tile._tok?.classList.toggle('robbed', tile.id === t.id);
      }
      this.prevRobber = game.robber;
    }
    const sum = game.dice && game.dice[0] + game.dice[1];
    for (const t of B.tiles) {
      t._tok?.classList.toggle('rolled', t.number === sum && t.id !== game.robber);
    }
  }

  // 可点击位置。触屏上路口和道路需要“点一下选中、再点一下确认”，避免误建。
  setHotspots(kind, ids, color) {
    const H = this.layers.hot;
    H.textContent = '';
    const keep = this.selected ? this.selected.key : null; // 状态刷新时保留选中
    this.hots = [];
    this.selected = null;
    this.svg.classList.toggle('placing', !!kind);
    if (!kind || !this.board) return;
    const B = this.board;
    const add = (g, x, y, fire, confirm, key, preview) => {
      const h = { g, x, y, fire, confirm, key, preview };
      g.addEventListener('pointerenter', ev => {
        if (ev.pointerType !== 'touch') {
          preview?.();
          g.classList.add('aim');
        }
      });
      g.addEventListener('pointerleave', () => g.classList.remove('aim'));
      if (preview) g.addEventListener('focus', preview, { once: true });
      this.hots.push(h);
      g.addEventListener('click', (ev) => this.hit(ev, () => this.pick(h)));
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          fire();
        }
      });
    };
    if (kind === 'vertex' || kind === 'city') {
      for (const id of ids) {
        const v = B.vertices[id];
        const g = el('g', { class: 'hot hot-v' + (kind === 'city' ? ' upgrade' : ''), transform: `translate(${v.x * S},${v.y * S})`, tabindex: 0, role: 'button', 'aria-label': kind === 'city' ? '升级为城市' : '在此建造' }, H);
        el('circle', { r: 25, fill: 'transparent' }, g);
        const city = kind === 'city';
        el('circle', { r: city ? 17 : 8.4, class: 'ring', fill: city ? 'none' : color }, g);
        if (!city) el('path', { d: 'M-3.5 0h7M0-3.5v7', class: 'cross', stroke: color === '#f5f5f5' ? '#16384b' : 'white', 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
        // 显示真正的棋子预览，不改变原有的点击范围。
        const preview = () => {
          if (g.querySelector('.ghost-piece')) return;
          drawBuilding(el('g', { class: 'ghost-piece' }, g), city ? 'city' : 'settlement', color);
        };
        add(g, v.x * S, v.y * S, () => this.handlers.vertex(id), true, kind + id, preview);
      }
    } else if (kind === 'edge') {
      for (const id of ids) {
        const e = B.edges[id];
        const a = B.vertices[e.v[0]];
        const b = B.vertices[e.v[1]];
        const mx = ((a.x + b.x) / 2) * S;
        const my = ((a.y + b.y) / 2) * S;
        const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const g = el('g', { class: 'hot hot-e', transform: `translate(${mx},${my}) rotate(${ang})`, tabindex: 0, role: 'button', 'aria-label': '在此修路' }, H);
        el('rect', { x: -21, y: -14, width: 42, height: 28, fill: 'transparent' }, g);
        el('rect', { x: -18, y: -4, width: 36, height: 8, rx: 4, class: 'ring', fill: color, stroke: color }, g);
        add(g, mx, my, () => this.handlers.edge(id), true, 'e' + id);
      }
    } else if (kind === 'tile') {
      for (const id of ids) {
        const t = B.tiles[id];
        const g = el('g', { class: 'hot hot-t', transform: `translate(${t.x * S},${t.y * S})`, tabindex: 0, role: 'button', 'aria-label': '把强盗移到这里' }, H);
        el('polygon', { points: hexPoints(0, 0, S * 0.9), class: 'ring' }, g);
        g.setAttribute('aria-label', `移动强盗到${TERRAIN_NAME[t.terrain]}${t.number || ''}`);
        add(g, t.x * S, t.y * S, () => this.handlers.tile(id), false, 't' + id);
      }
    }
    if (keep) {
      const h = this.hots.find((x) => x.key === keep);
      if (h) this.select(h);
    }
  }

  isTouch() {
    return window.matchMedia('(pointer: coarse)').matches;
  }

  pick(h) {
    if (!h.confirm || !this.isTouch() || this.selected === h) {
      this.select(null);
      return h.fire();
    }
    this.select(h);
  }

  select(h) {
    if (this.selected) this.selected.g.classList.remove('sel');
    this.selected = h;
    if (h) {
      h.preview?.();
      h.g.classList.add('sel');
      h.g.parentNode.appendChild(h.g); // 置于最上层
    }
    if (this.handlers.select) this.handlers.select(!!h);
  }

  // 触屏：点在空白处时，选中附近最近的可建造位置
  snap(ev) {
    if (!this.hots || !this.hots.length || !this.isTouch() || this.dragMoved) return;
    if (!this.hots[0].confirm) return;
    const m = this.svg.getScreenCTM();
    if (!m) return;
    const pt = this.svg.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    const p = pt.matrixTransform(m.inverse());
    let best = null;
    let bd = Infinity;
    for (const h of this.hots) {
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    // 屏幕距离 36px 以内才吸附
    if (best && bd * m.a <= 36) this.select(best);
    else this.select(null);
  }

  hit(ev, fn) {
    if (this.dragMoved) return;
    ev.stopPropagation();
    fn();
  }

  // ---------- 坐标换算 ----------
  toScreen(x, y) {
    const pt = this.svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    const m = this.svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const r = pt.matrixTransform(m);
    return { x: r.x, y: r.y };
  }
  tileScreen(tid) {
    const t = this.board.tiles[tid];
    return this.toScreen(t.x * S, t.y * S);
  }
  vertexScreen(vid) {
    const v = this.board.vertices[vid];
    return this.toScreen(v.x * S, v.y * S);
  }
  edgeScreen(eid) {
    const e = this.board.edges[eid];
    const a = this.board.vertices[e.v[0]];
    const b = this.board.vertices[e.v[1]];
    return this.toScreen(((a.x + b.x) / 2) * S, ((a.y + b.y) / 2) * S);
  }

  // 只用公开地图做提示，不参与产出或交易判定。
  highlightResource(resource, duration = 0) {
    clearTimeout(this.highlightTimer);
    if (!this.board) return;
    if (resource || this.highlighted) {
      for (const tile of this.board.tiles) {
        const active = Boolean(resource && resource === tile.resource);
        tile._g.classList.toggle('source', active);
        tile._g.classList.toggle('dim', Boolean(resource && !active));
      }
    }
    this.highlighted = resource;
    if (duration) this.highlightTimer = setTimeout(() => this.highlightResource(null), duration);
  }

  flashNumber(num) {
    if (!this.board) return;
    for (const t of this.board.tiles) {
      if (t.number !== num) continue;
      const g = t._g;
      const cls = t.id === this.prevRobber ? 'blocked' : 'hit';
      g.classList.remove('hit', 'blocked');
      void g.getBoundingClientRect();
      g.classList.add(cls);
      if (t._tok) {
        t._tok.classList.remove('bump');
        void t._tok.getBoundingClientRect();
        t._tok.classList.add('bump');
      }
    }
  }
  shakeTile(tid) {
    const g = this.board.tiles[tid]._g;
    g.classList.remove('shake');
    void g.getBoundingClientRect();
    g.classList.add('shake');
  }

  // ---------- 平移/缩放 ----------
  applyVB() {
    const { x, y, w, h } = this.vb;
    this.svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    this.svg.classList.toggle('compact', this.svg.clientWidth / w < .72);
  }
  fit() {
    if (!this.home) return;
    const r = this.svg.getBoundingClientRect();
    this.panned = false;
    // 给操作提示留出一行，横屏手机优先保证棋盘的可用高度。
    const playable = this.svg.id === 'board';
    const inset = playable ? Math.min(47, r.height * .09) : 0;
    const tools = playable && r.width < 460 && r.height < r.width * 1.22 ? 37 : 0;
    const aspect = r.width && r.height ? r.width / (r.height - inset - tools) : 1;
    let { x, y, w, h } = this.home;
    if (w / h < aspect) {
      const nw = h * aspect;
      x -= (nw - w) / 2;
      w = nw;
    } else {
      const nh = w / aspect;
      y -= (nh - h) / 2;
      h = nh;
    }
    const top = r.width ? (inset * w) / r.width : 0;
    const bottom = r.width ? (tools * w) / r.width : 0;
    this.vb = { x, y: y - top, w, h: h + top + bottom };
    this.applyVB();
  }
  zoom(f, cx, cy) {
    this.panned = true;
    const r = this.svg.getBoundingClientRect();
    const px = cx === undefined ? 0.5 : (cx - r.left) / r.width;
    const py = cy === undefined ? 0.5 : (cy - r.top) / r.height;
    const nw = Math.max(this.home.w * 0.3, Math.min(this.home.w * 2.2, this.vb.w * f));
    const real = nw / this.vb.w;
    const nh = this.vb.h * real;
    this.vb.x += (this.vb.w - nw) * px;
    this.vb.y += (this.vb.h - nh) * py;
    this.vb.w = nw;
    this.vb.h = nh;
    this.applyVB();
  }
  setupPanZoom() {
    const svg = this.svg;
    const pts = new Map();
    let last = null;
    let pinch = null;
    svg.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY > 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
      },
      { passive: false }
    );
    svg.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dragMoved = false;
      last = { x: e.clientX, y: e.clientY };
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    svg.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoom(pinch / d, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinch = d;
        this.dragMoved = true;
        return;
      }
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      if (!this.dragMoved && Math.hypot(dx, dy) < 6) return;
      if (!this.dragMoved) svg.setPointerCapture(e.pointerId);
      this.dragMoved = true;
      const r = svg.getBoundingClientRect();
      this.panned = true;
      this.vb.x -= (dx * this.vb.w) / r.width;
      this.vb.y -= (dy * this.vb.h) / r.height;
      last = { x: e.clientX, y: e.clientY };
      this.applyVB();
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      setTimeout(() => (this.dragMoved = false), 0);
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    window.addEventListener('resize', () => this.fit());
    svg.addEventListener('click', (e) => this.snap(e));
  }
}
