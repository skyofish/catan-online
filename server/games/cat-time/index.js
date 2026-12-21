'use strict';

// 单人陪伴。只借用平台已验证的连接统计在线人数，不创建对局或胜负记录。
module.exports = ({ userConns, db, requireUser, HttpError, readBody, rateLimit }) => {
  const id = 'cat-time';
  function present(conns) {
    for (const conn of conns || []) if (conn.game?.id === id) return true;
    return false;
  }
  function summary() {
    let playing = 0;
    for (const conns of userConns.values()) if (present(conns)) playing++;
    return { playing, mineText: '轻抚脸颊，听听橘子的呼噜声' };
  }
  const choices = new Set(['chin', 'left', 'right', 'head', 'back', 'play']);
  const routes = {
    'GET /api/cat-time/memory': req => db.getCatPreferences(requireUser(req).id),
    'POST /api/cat-time/memory': async req => {
      const user = requireUser(req);
      rateLimit(req, 'cat:' + user.id, 60, 60000);
      const data = await readBody(req);
      if (!choices.has(data?.kind) || Object.keys(data).length !== 1) {
        throw new HttpError(400, '未知的互动');
      }
      return db.recordCatPreference(user.id, data.kind);
    },
  };
  return {
    id, summary, handlers: {}, routes,
    presence: userId => present(userConns.get(userId)) ? 'playing' : 'idle',
    rateKey: () => false,
    onConnect() {}, onClose() {}, kickUser() {}, shutdown() {},
  };
};
