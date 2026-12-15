const modes = new Map([
  ['off', ['普通', '极速', '直接决策，等待最短']],
  ['low', ['困难', 'Low', '简单推理，兼顾速度']],
  ['high', ['大师', 'High', '深入推理，适合复杂局面']],
  ['max', ['地狱', 'Max', '最高推理强度，等待最久']],
]);

export function aiTag(player) {
  const mode = modes.get(player.effort);
  return mode ? 'AI · ' + mode[0] : 'AI';
}

// 仅添加 AI 时弹出，内置电脑和未开放分档的提供商保留原流程。
export function addBot(state, send, data) {
  const room = state.room;
  if (!room) return;
  const choices = room.aiEfforts?.filter(key => modes.has(key));
  if (!(data.ai || data.level === 'ai') || !choices?.length) return send('addBot', data);
  const dialog = document.createElement('dialog');
  dialog.className = 'ai-picker';
  dialog.setAttribute('aria-labelledby', 'ai-title');
  const role = data.role === 'hunter' ? '追猎者' : data.role === 'survivor' ? '求生者' : '玩家';
  dialog.innerHTML = `<form method="dialog">
    <header><strong id="ai-title">添加 AI ${role}</strong><button value="" aria-label="取消添加">×</button></header>
    <p>选择难度即可加入，同一房间可混搭。</p>
    ${choices.map(key => {
      const [name, label, tip] = modes.get(key);
      return `<button class="ai-choice" value="${key}"><b>${name}</b><small>${label}</small><span>${tip}</span></button>`;
    }).join('')}
    <footer>DeepSeek 按用量计费，推理越深通常越贵。超时后由内置电脑接管本次决策。</footer>
  </form>`;
  dialog.onclose = () => {
    dialog.remove();
    const effort = dialog.returnValue;
    if (choices.includes(effort) && state.room?.code === room.code && state.room?.host === room.host) {
      send('addBot', { ...data, effort });
    }
  };
  document.body.append(dialog);
  dialog.showModal();
}
