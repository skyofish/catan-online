// 平台负责会话和在线状态。单人互动只在浏览器里计算。
import { api, getSession, goToLogin, takeHashSession, upgradeToHttps, wsUrl } from '/js/session.js';
import { initFullscreen } from '/js/fullscreen.js';

takeHashSession();
upgradeToHttps();
initFullscreen();

let socket = null, timer = 0, delay = 1000, leaving = false;
function leave() {
  leaving = true;
  clearTimeout(timer);
  socket?.close();
}
function login(message) {
  leave();
  goToLogin(message);
}
function connect() {
  if (leaving) return;
  if (!getSession()) return login();
  const conn = socket = new WebSocket(wsUrl('/cat-time/ws'));
  conn.onopen = () => conn.send(JSON.stringify({ t: 'hello', d: { session: getSession() } }));
  conn.onmessage = ({ data }) => {
    const { t, d } = JSON.parse(data);
    if (t === 'hello') delay = 1000;
    if (t === 'kicked' || t === 'auth') login(d?.reason || '请重新登录游戏厅');
  };
  conn.onclose = () => {
    if (conn !== socket || leaving) return;
    timer = setTimeout(connect, delay);
    delay = Math.min(15000, delay * 2);
  };
}
async function openGame() {
  if (!getSession()) return login();
  try {
    await api('/api/session');
    connect();
    await import('./game.js?v=20');
  } catch (error) {
    if (error.status === 401 || error.status === 403) return login('请重新登录游戏厅');
    const retry = document.createElement('button');
    retry.textContent = '暂时未能进入，点此重试';
    retry.onclick = () => location.reload();
    document.getElementById('loading').replaceChildren(retry);
  }
}
window.addEventListener('pagehide', leave);
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) { leaving = false; openGame(); }
});
openGame();
