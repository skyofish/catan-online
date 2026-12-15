'use strict';
const assert = require('node:assert/strict');
const { Game } = require('../server/games/catan/game');
const path = require.resolve('../server/games/catan/ai');
Object.assign(process.env, {
  DEEPSEEK_API_KEY: 'fake-secret', DEEPSEEK_MODEL: '', AI_TIMEOUT_MS: '100',
  ZHIPU_API_KEY: 'legacy', ZHIPU_API_URL: 'https://example.invalid', ZHIPU_THINKING: '1',
});
const ai = require(path);
async function run() {
  const players = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id, color: '#000' }));
  const g = new Game({ size: 4, targetVP: 10 }, players);
  const [pid] = g.activePlayers();
  global.fetch = async (url, init) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    assert.equal(init.headers.Authorization, 'Bearer fake-secret');
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'deepseek-flash');
    assert.equal(body.thinking.type, 'disabled');
    assert.equal(body.response_format.type, 'json_object');
    const v = Number(body.messages[1].content.match(/v(\d+):/)[1]);
    return Response.json({ choices: [{ message: { content: JSON.stringify({ v }) } }],
      usage: { prompt_tokens: 200, completion_tokens: 10, prompt_cache_hit_tokens: 128 } });
  };
  assert.ok(g.act(pid, await ai.decide(g, pid, {})).ok);
  assert.equal(ai.publicStats().cachedTokens, 128);
  const requests = [];
  global.fetch = async (_, init) => {
    const body = JSON.parse(init.body);
    requests.push([body.thinking.type, body.reasoning_effort, body.max_tokens]);
    return Response.json({ choices: [{ message: { content: '{}' } }] });
  };
  await Promise.all(['low', 'max', 'high', 'off'].map(mode => ai.ask('test', 80, ai.SYSTEM, mode)));
  assert.deepEqual(requests, [['enabled', 'low', 1024], ['enabled', 'max', 4096],
    ['enabled', 'high', 2048], ['disabled', undefined, 80]]);
  assert.throws(() => ai.validateEffort('max', true), /档位/);
  assert.throws(() => ai.validateEffort('medium'), /档位/);
  assert.equal(ai.validateEffort(undefined), 'off');
  global.fetch = async () => Response.json({error:{message:'fake-secret'}}, {status:429});
  await assert.rejects(ai.ask('test'), /HTTP 429/);
  assert.ok(!JSON.stringify(ai.publicStats()).includes('fake-secret'));
  global.fetch = async () => Response.json({choices: [{ message: { content: 'oops' } }]});
  await assert.rejects(ai.ask('test'), /JSON/);
  global.fetch = (_, {signal}) => new Promise((_, reject) => {
    const timer = setTimeout(() => reject(Error('timeout missing')), 1000);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); });
  });
  await assert.rejects(ai.ask('test'), {name:'TimeoutError'});
  assert.equal(ai.publicStats().errors, 3);
  assert.equal(ai.publicStats().lastError, '请求超时');
  delete process.env.DEEPSEEK_API_KEY;
  delete require.cache[path];
  assert.equal(require(path).CFG.key, 'legacy');
  console.log('AI provider tests passed');
}
run().catch(e => { console.error(e); process.exitCode = 1; });
