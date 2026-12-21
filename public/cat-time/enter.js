// 平台负责会话、在线状态和每个账号的抚摸及玩耍偏好。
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
let playingSession;
async function openGame() {
  if (!getSession()) return login();
  try {
    const session = getSession();
    if (playingSession && playingSession !== session) return location.reload();
    await api('/api/session');
    if (session !== getSession()) return location.reload();
    playingSession = session;
    // A restored tab must never send the previous player's preferences to
    // the new player. A small keepalive POST survives a quick return home.
    window.mikanAccount = async kind => {
      if (session !== getSession()) throw Error('账号已切换');
      const response = await fetch('/api/cat-time/memory', {
        method: kind ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + session, 'Content-Type': 'application/json' },
        body: kind ? JSON.stringify({ kind }) : undefined,
        keepalive: !!kind, signal: AbortSignal.timeout?.(6000),
      });
      if (!response.ok || session !== getSession()) throw Error('暂时未能同步偏好');
      return response.json();
    };
    connect();
    await import('./game.js?v=25.2');
  } catch (error) {
    if (error.status === 401 || error.status === 403) return login('请重新登录游戏厅');
    const retry = document.createElement('button');
    retry.textContent = '暂时未能进入，点此重试';
    retry.onclick = () => location.reload();
    document.getElementById('loading').replaceChildren(retry);
  }
}
window.addEventListener('storage', () => {
  if (playingSession && getSession() !== playingSession) location.reload();
});
window.addEventListener('pagehide', leave);
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) { leaving = false; openGame(); }
});
openGame();
