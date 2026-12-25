// 所有坐标均使用棋盘单位，图集与画面装饰共用地图的缩放矩阵。
export const S = 60;
export function el(tag, attrs, parent) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value);
  }
  parent.appendChild(node);
  return node;
}

// 沿仅接壤一块地的边走一圈。整圈只描一次边，避免浪花穿过内陆。
export function drawCoast(layer, board) {
  const next = new Map();
  for (const tile of board.tiles) {
    tile.edges.forEach((id, i) => {
      if (board.edges[id].tiles.length === 1) next.set(tile.vertices[i], tile.vertices[(i + 1) % 6]);
    });
  }
  let id = next.keys().next().value;
  const points = [];
  for (let i = 0; i < next.size; i++) {
    const v = board.vertices[id];
    points.push({ x: v.x * S, y: v.y * S });
    id = next.get(id);
  }
  const n = points.length;
  // 顺时针沿每段海边取样，向外作法线。三组不同波长使沙滩轮廓不随重复的六边形折线走。
  const contour = (distance, amplitude) => {
    const samples = [];
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n];
      const dx = (b.x - a.x) / S, dy = (b.y - a.y) / S;
      for (let j = 0; j < 9; j++) {
        const k = i * 9 + j;
        const width = distance + amplitude * (Math.sin(k * .63) + .45 * Math.sin(k * 1.37) + .24 * Math.cos(k * 2.6));
        const along = S * (j + .5) / 9;
        samples.push({ x: a.x + dx * along + dy * width, y: a.y + dy * along - dx * width });
      }
    }
    const pair = (x, y) => x.toFixed(1) + ',' + y.toFixed(1);
    const mid = (a, b) => pair((a.x + b.x) / 2, (a.y + b.y) / 2);
    let d = 'M' + mid(samples.at(-1), samples[0]);
    for (const [i, p] of samples.entries()) d += 'Q' + pair(p.x, p.y) + ' ' + mid(p, samples[(i + 1) % samples.length]);
    return d + 'Z';
  };
  const breakers = contour(17, 2.6);
  const beach = contour(9, 1.9);
  el('path', { d: breakers, fill: '#46e8d699', stroke: '#56f8e744', 'stroke-width': 10 }, layer);
  el('path', { d: beach, fill: '#f4d395', stroke: '#d5fff3', 'stroke-width': 4, 'paint-order': 'stroke' }, layer);
  el('path', { d: beach, fill: 'none', stroke: '#fff2bf', 'stroke-width': 2.2, 'stroke-dasharray': '12 3 29 7' }, layer);
  el('path', { d: 'M' + points.map(p => p.x + ',' + p.y).join('L') + 'Z', fill: '#e2af69', stroke: '#e6b872', 'stroke-width': 6 }, layer);
  for (const d of [breakers, contour(13, 1.7)]) {
    el('path', { d, class: 'foam', fill: 'none', stroke: '#effffc', 'stroke-width': 1.6,
      'stroke-dasharray': '14 6 3 20 7 30 26 47', 'stroke-linecap': 'round' }, layer);
  }
}

const biomes = ['forest', 'hills', 'pasture', 'fields', 'mountains', 'desert'];

export function drawLandscape(tile, terrain, variant) {
  const art = el('g', { class: 'art', 'clip-path': 'url(#hexclip)' }, tile);
  const index = biomes.indexOf(terrain);
  // 每列 120 单位，裁切时为插画的四边留出少量出血。
  const side = variant % 2 ? 'atlas' : 'meadows';
  const flip = variant % 4 >= 2 ? -1 : 1;
  const crop = el('svg', { x: -60, y: -60, width: 120, height: 120, overflow: 'hidden',
    viewBox: `${index % 3 * 120} ${index >= 3 ? 120 : 0} 120 120` }, art);
  if (flip < 0) crop.setAttribute('transform', 'scale(-1 1)');
  el('image', { href: '/catan/art/' + side + '.jpg', width: 360, height: 240 }, crop);
  el('rect', { x: -52, y: -60, width: 104, height: 120, fill: 'url(#g-glaze)' }, art);
  if (terrain === 'fields' && variant % 4 === 0) {
    const mill = el('g', { transform: `translate(${flip * -26} -10)`, stroke: '#693b27', 'stroke-width': 1, 'stroke-linejoin': 'round' }, art);
    mill.innerHTML = `
      <ellipse cy="16" cx="3" rx="11" ry="2.4" fill="#75432566" stroke="none"/>
      <path d="M-7 15 -4 -1H4L7 15Q0 18-7 15" fill="#fff6d7"/>
      <path d="M2 0 4 0 7 15 3 16Z" fill="#dcb37d" stroke="none"/>
      <path d="M-2 16v-5a2 2 0 0 1 4 0v5" fill="#6f452f"/>
      <path d="M-6 1Q-5-5 0-7Q5-4 6 1Z" fill="#c9472b"/>
      <g class="sails" style="animation-delay:-${variant}s">
        ${[0,90,180,270].map(a=>`<path transform="rotate(${a})" d="M0 0V-12H3L2-4H0" fill="#fff4d3"/>`).join('')}
      </g><circle r="1.8" fill="#d58935"/>`;
  } else if (terrain === 'forest' || terrain === 'mountains') {
    const glint = el('g', { transform: 'translate(' + flip * (terrain === 'forest' ? 28 : -20) + ' 32)' }, art);
    el('path', { d: 'M0-6 Q.6 0 5 0 Q0 .5 0 6 Q-.6 0-5 0Q0-.5 0-6', class: 'glint',
      style: 'animation-delay:-' + (variant * 1.7) + 's', fill: terrain === 'forest' ? '#fff590' : '#fff' }, glint);
  } else if (terrain === 'pasture' && variant % 2 === 0) {
    const insect = el('g', { transform: 'translate(' + flip * 32 + ' 10)' }, art);
    insect.innerHTML = `<g class="butterfly" style="animation-delay:-${variant}s"><path d="M0 1Q-6-3-4-5Q-1-5 0-1Q3-7 4-4Q5-2 0 1" fill="#fffce3" stroke="#935723" stroke-width=".7"/></g>`;
  }
}

export function drawPort(layer, board, port, delay) {
  const { x, y, type } = port;
  const pier = el('g', { class: 'port', style: '--delay:' + delay + 'ms' }, layer);
  for (const id of port.vertices) {
    const v = board.vertices[id];
    const ends = { x1: v.x * S, y1: v.y * S, x2: x * S, y2: y * S };
    el('line', {...ends, stroke: '#54362a', 'stroke-width': 6 }, pier);
    el('line', {...ends, stroke: '#da9850', 'stroke-width': 4.6, 'stroke-dasharray': '4 1' }, pier);
    el('line', {...ends, stroke: '#ffe0a0', 'stroke-width': 4.6, 'stroke-dasharray': '1 4' }, pier);
  }
  const token = el('g', { transform: `translate(${x * S},${y * S})` }, pier);
  el('circle', { r: 20, cy: 2.2, fill: '#11394c', opacity: .75 }, token);
  el('circle', { r: 19.7, fill: '#6b3d25', stroke: '#ffe6a2', 'stroke-width': 1.2 }, token);
  el('circle', { r: 17.3, fill: '#163e51', stroke: '#ca9048', 'stroke-width': 1.3 }, token);
  el('path', { d: 'M-16 2A16 16 0 1 1 16 2Q0 6-16 2', fill: '#fff2ca' }, token);
  el('use', { href: '#i-' + (type === 'any' ? 'ship' : type), x: -11.5, y: -18, width: 23, height: 23 }, token);
  el('text', { y: 13, class: 'port-ratio', text: type === 'any' ? '3:1' : '2:1' }, token);
  return pier;
}

export function drawBuilding(g, type, color) {
  g.setAttribute('color', color);
  // 屋顶、墙体和门廊分开着色，浅色玩家也保留深色轮廓。
  g.innerHTML = `
    <ellipse rx="${type === 'city' ? 19 : 14}" ry="5" cy="10" cx="2" fill="#43241480"/>
    <g stroke="#34231d" stroke-width="1.4" stroke-linejoin="round" fill="currentColor">
    ${type === 'city' ? `
      <path d="M-16 11V-4H-9V-14H6V-6H16V11Z"/>
      <path d="M3-13H7V-4H16V11H4Z" fill="#250c0a55" stroke="none"/>
      <path d="M-13-10-2-22 10-10Z M-18-2-13-10-8-2ZM4-3 11-13 18-3Z"/>
      <path d="M-2-21 10-10H2ZM11-12 18-3H13Z" fill="#35110966" stroke="none"/>
      <path d="M-11-10-2-20 M-16-2-13-8 M6-3 11-11" fill="none" stroke="#fff5c4" stroke-width="1.3"/>
      <path d="M-7 11V5a5 5 0 0 1 10 0v6" fill="#55382d"/>
      <path d="M-4-7H0v4H-4Z M-14 2h3v4h-3ZM9 1h4v5H9Z" fill="#fff9ac" stroke-width="1"/>
      <path d="M-2-22v-8l11 3-11 3" stroke-width="1" fill="currentColor"/>
      ` : `
      <path d="M-11 9V-2L-3-12 11-2V8L3 11Z"/>
      <path d="M3 11V-2L11-4V8Z" fill="#210b0a66" stroke-width=".7"/>
      <path d="M-14-1-4-13 5-14 14-3 4 0-4-8-11 0Z"/>
      <path d="M-3-12 5-13 13-3 5-1Z" fill="#fff8d24d" stroke="none"/>
      <path d="M-12-1-4-11 4-12" fill="none" stroke="#fff7dc" stroke-width="1.4"/>
      <path d="M-7 10V5a3 3 0 0 1 6 0v5" fill="#593529"/>
      <path d="M6 2 9 1V5L6 6Z" fill="#fff5a1" stroke-width=".8"/>
      `}
    </g>`;
}

export function drawBandit(layer) {
  const bandit = el('g', { class: 'robber' }, layer);
  bandit.innerHTML = `<ellipse cy="16" rx="14" ry="5" fill="#39243177"/>
    <g class="robber-body" stroke="#241d27" stroke-linejoin="round" stroke-width="1.3">
      <path d="M-9 15Q-7-5 1-6Q12-3 11 14L6 16 1 14-5 17Z" fill="#3d3951"/>
      <path d="M-8-1Q-15-6-10-15Q-5-24 9-21L7-19Q18-3 8 0Z" fill="#474661"/>
      <path d="M-10-10Q-5-21 5-20Q-1-19-5-12Z" fill="#90869c" stroke="none"/>
      <path d="M-9-4Q1-20 10-6Q8 1 0 0Q-8 0-9-4" fill="#191822"/>
      <g class="eyes" fill="#ffe393" stroke="none"><ellipse cx="-3" cy="-6" rx="1.4" ry="2.3"/><ellipse cx="5" cy="-6" rx="1.4" ry="2.3"/></g>
      <path d="M-10-2Q0 1 10-2Q7 5-5 4L-14 9-13 5-17 4-9 2Z" fill="#df5937"/>
      <path d="M6 13Q1 8 7 5L6 2 12 3 11 5Q20 16 6 13" fill="#b17b4f"/>
    </g>`;
  el('title', { text: '强盗占领，暂停产出' }, bandit);
  return bandit;
}

// 白鸥、海上倒影与风吹的草籽独立于棋盘。即使缩放地图，装饰也不会接收点击。
export function dressScene() {
  const sky = document.querySelector('.coast');
  for (const scene of [sky, document.querySelector('.home-sea'), document.querySelector('.board-wrap')]) {
    const ambient = document.createElement('div');
    ambient.className = 'ambience';
    ambient.setAttribute('aria-hidden','true');
    if (scene === sky) {
      ambient.innerHTML = `<div class="flock">${[0,1,2,3].map(i=>`<svg viewBox="0 0 50 26" class="gull gull-${i}">
        <path d="M25 15Q17 4 0 5Q14 7 22 18L27 18Q39 8 50 9Q38 5 25 15" fill="#fffef1"/>
        <path d="m21 16 7 1 3 2-9 1-4-2Z" fill="#fff4d8"/></svg>`).join('')}</div>`;
    } else {
      ambient.innerHTML = `<div class="voyage"><svg viewBox="0 0 40 42"><path d="M5 35Q16 39 37 34M6 39Q16 38 29 39M4 32H0" fill="none" stroke="#b2fff1" stroke-width="1.4" stroke-linecap="round"/><use href="#i-ship" x="3" y="1" width="35" height="35"/></svg></div>`;
    }
    for (let i = 0; i < (scene === sky ? 9 : 20); i++) {
      const speck = document.createElement('i');
      const seed = scene === sky;
      speck.style.cssText = `left:${(37 * i + 3) % 100}%;top:${seed ? 65 + (13 * i % 35) : (23 * i + 8) % 100}%;animation-delay:-${i * 1.84}s;animation-duration:${(seed ? 9 : 4) + (i % 5)}s`;
      ambient.appendChild(speck);
    }
    scene.prepend(ambient);
  }
}
