import test from 'node:test';
import assert from 'node:assert/strict';
import { answersChoice, buildConversationMessages, choiceOptions, wantsAction, worldQuestion } from '../src/plugins/ai-companion/conversation.js';
import { readSeatOrder } from '../src/plugins/ai-companion/seating.js';
import { createBrain } from '../src/plugins/ai-companion/brain.js';
import { addressed } from '../src/plugins/ai-companion/net.js';

test('ordinary preference questions stay conversational, while natural requests still select action tools', () => {
  const question = 'ラーメンとうどんどっちがいい？';
  assert.equal(wantsAction(question), false);
  assert.equal(worldQuestion(question), false);
  const choices = choiceOptions(question);
  assert.deepEqual(choices, ['ラーメン', 'うどん']);
  assert.equal(answersChoice('噴水の周りを散歩しよう。', choices), false);
  assert.equal(answersChoice('うどんかな。', choices), true);
  const messages = buildConversationMessages({ system: 'Reply directly', name: 'AI', text: question });
  assert.deepEqual(messages.map(m => m.role), ['system', 'user']);
  assert.equal(messages.at(-1).content, question);
  for (const text of ['すわって', '近くのベンチに座って', 'ジャンプしてから手を振って', 'ちょっと待ってて', 'こっちに来てくれる？'])
    assert.ok(wantsAction(text), text);
  assert.equal(wantsAction('近くにベンチあるでしょう？'), false);
  assert.ok(worldQuestion('近くにベンチあるでしょう？'));
});

test('named seating requests are direct, bench-specific, and do not mistake conversation for a command', () => {
  assert.deepEqual(readSeatOrder(addressed('とりぴぃ、すわって', true, 'とりぴぃ')), { tool: 'sit', args: {} });
  assert.deepEqual(readSeatOrder('近くのベンチに座って'), { tool: 'sit', args: { target: 'bench' } });
  assert.deepEqual(readSeatOrder('ベンチに座ろう'), { tool: 'sit', args: { target: 'bench' } });
  assert.deepEqual(readSeatOrder('立って'), { tool: 'stand', args: {} });
  for (const text of ['座るのって楽だよね', '近くにベンチあるでしょう？', '座らないで', '私が座ってもいい？', '座ってから手を振って']) assert.equal(readSeatOrder(text), null, text);
});

test('lost WebGPU or stuck inference resolves pending replies and reinitializes once', async () => {
  const workers = [];
  const states = [];
  const brain = createBrain({ spawn: () => { const w = { terminate(){this.ended=true;}, postMessage(){} }; workers.push(w); return w; },
    gpu: () => ({}), replyMs: 20, stalledMs: 1000, onStatus: state => states.push(state) });
  brain.start();
  workers[0].onmessage({ data: { type: 'ready' } });
  const first = brain.reply([]);
  workers[0].onmessage({ data: { type: 'device-lost', message: 'WebGPU device lost' } });
  assert.equal(await first, '');
  assert.equal(brain.status(), 'recovering');
  assert.ok(workers[0].ended);
  workers[1].onmessage({ data: { type: 'ready' } });
  assert.equal(await brain.reply([]), '');
  assert.equal(brain.status(), 'failed');
  assert.equal(brain.lastError(), 'Inference timed out');
  assert.deepEqual(states, ['loading','ready','recovering','ready','failed']);
  brain.stop();
});

test('a new user turn cancels stale generation without restarting the model', async () => {
  const sent = [];
  const worker = { postMessage(value) { sent.push(value); }, terminate() {} };
  const brain = createBrain({ spawn: () => worker, gpu: () => ({}) });
  brain.start();
  worker.onmessage({ data: { type: 'ready' } });
  const idle = brain.reply([{ role:'user', content:'idle' }]);
  assert.deepEqual(sent[0], { type: 'initialize', modelId: brain.model().id });
  const first = sent[1].id;
  brain.cancel();
  assert.equal(await idle, '');
  assert.deepEqual(sent[2], { type: 'cancel', id: first });
  const user = brain.reply([{ role:'user', content:'ラーメンとうどんどっちがいい？' }]);
  worker.onmessage({ data: { type: 'reply', id: first, text:'噴水に行こう' } });
  worker.onmessage({ data: { type: 'reply', id: sent[3].id, text:'うどんかな' } });
  assert.equal(await user, 'うどんかな');
  assert.equal(brain.status(), 'ready');
  brain.stop();
});
