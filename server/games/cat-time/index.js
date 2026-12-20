'use strict';

// 单人陪伴。只借用平台已验证的连接统计在线人数，不创建对局或胜负记录。
module.exports = ({ userConns }) => {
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
  return {
    id, summary, handlers: {}, routes: {},
    presence: userId => present(userConns.get(userId)) ? 'playing' : 'idle',
    rateKey: () => false,
    onConnect() {}, onClose() {}, kickUser() {}, shutdown() {},
  };
};
