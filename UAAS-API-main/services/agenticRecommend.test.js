'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { recommendWithAgents, ToolRegistry, TokenBudget } = require('./agenticRecommend');

const hit = (id, distance = 0.2, level = 'CCF B', deadline = 2000) => ({
  id, distance, metadata: { title: 'Conference ' + id, category: 'Vision', ccfLevel: level, ddlTimestamp: deadline },
});

test('explicit topical search falls back to labelled historical conferences without relaxing CCF level', async () => {
    const calls = [];
    const result = await recommendWithAgents({ query: '计算机视觉 CCF B 类以上会议', intentSource: 'explicit', now: 1000, limit: 2,
        chat: async () => null,
        searchMeetings: async (query, count, options) => {
            calls.push(options);
            return options ? [] : [hit(1, 0.1, 'CCF A', 900), hit(2, 0.01, 'CCF C', 900)];
        },
    });
    assert.equal(result.historicalFallback, true);
    assert.equal(calls[1], undefined);
    assert.deepEqual(result.recommendations.map(item => item.id), [1]);
    assert.match(result.recommendations[0].reason, /历史会议.*已截止/);
});

test('explicit open-submission request and course recommendation do not fall back to expired meetings', async () => {
    for (const [query, intentSource] of [['计算机视觉 未截止会议', 'explicit'], ['计算机视觉', 'course-profile']]) {
        const result = await recommendWithAgents({ query, intentSource, now: 1000, limit: 2, chat: async () => null,
            searchMeetings: async () => [hit(1, 0.1, 'CCF A', 900)],
        });
        assert.equal(result.historicalFallback, false);
        assert.deepEqual(result.recommendations, []);
    }
});

test('explicit CCF B or higher search separates semantic keywords from hard filters', async () => {
    const calls = [];
    const result = await recommendWithAgents({ query: '计算机视觉 CCF B 类以上会议', intentSource: 'explicit', now: 1000, limit: 2,
        chat: async () => null,
        searchMeetings: async (query, count, options) => {
            calls.push({ query, count, options });
            return [hit(1, 0.1, 'CCF-B类'), hit(2, 0.2, 'CCF A级'), hit(3, 0.05, 'CCF C'), hit(4, 0.07, 'CCF A', 999)];
        },
    });
    assert.equal(calls[0].query.includes('CCF'), false);
    assert.equal(calls[0].count, 80);
    assert.equal(calls[0].options.deadlineAfter, 1000);
    assert.deepEqual(result.recommendations.map(item => item.id), [1, 2]);
    assert.deepEqual(result.recommendations.map(item => item.ccfLevelCode), ['B', 'A']);
    assert.equal(result.retrievalStats[0].levelMismatch, 1);
    assert.equal(result.retrievalStats[0].expired, 1);
});

test('sufficient results stop after one retrieval and retain the existing response schema', async () => {
  const calls = [];
  const result = await recommendWithAgents({ query: '计算机视觉', now: 1000, limit: 2,
    searchMeetings: async (query, count) => { calls.push([query, count]); return [hit(1), hit(2)]; },
    chat: async prompt => prompt.startsWith('把') ? '{"query":"computer vision"}' : prompt.startsWith('评估') ? '{"sufficient":true}' : '{"1":"视觉方向匹配"}',
  });
  assert.equal(calls.length, 1);
  assert.equal(result.rounds, 1);
  assert.equal(result.recommendations.length, 2);
  assert.equal(result.recommendations[0].reason, '视觉方向匹配');
  assert.deepEqual(Object.keys(result.recommendations[0]), ['id', 'title', 'ccfLevel', 'ccfLevelCode', 'category', 'ddlTimestamp', 'reason']);
});

test('reflection performs a second retrieval only when needed, merges and deduplicates', async () => {
  let count = 0;
  const result = await recommendWithAgents({ query: '语义分割 CCF B 类以上', now: 1000, limit: 2,
    searchMeetings: async () => ++count === 1 ? [hit(1), hit(3, 0.1, 'CCF C'), hit(4, 0.1, 'CCF A', 999)] : [hit(1, 0.15), hit(2, 0.3, 'CCF A')],
    chat: async prompt => prompt.startsWith('把') ? '{"query":"semantic segmentation"}' : prompt.startsWith('评估') ? '{"sufficient":false,"nextQuery":"computer vision segmentation"}' : '{}',
  });
  assert.equal(count, 2);
  assert.equal(result.rounds, 2);
  assert.deepEqual(result.recommendations.map(c => c.id), [1, 2]);
});

test('preference reranks valid candidates and LLM budget exhaustion avoids calls', async () => {
  let chatCalls = 0;
  const result = await recommendWithAgents({ query: '视觉', now: 1000, limit: 2, tokenBudget: 1,
    preference: { ccf: { A: 5 }, cat: {} },
    searchMeetings: async () => [hit(1, 0.1, 'CCF B'), hit(2, 0.25, 'CCF A')],
    chat: async () => { chatCalls++; throw new Error('unexpected'); },
  });
  assert.equal(chatCalls, 0);
  assert.equal(result.rounds, 1);
  assert.deepEqual(result.recommendations.map(c => c.id), [2, 1]);
});

test('registry rejects unknown tools and duplicate registration; reservations are bounded', async () => {
  const registry = new ToolRegistry();
  registry.register('echo', async v => v);
  assert.equal(await registry.call('echo', 'ok'), 'ok');
  assert.throws(() => registry.register('echo', () => {}));
  await assert.rejects(registry.call('unknown', {}));
  const budget = new TokenBudget(200);
  assert.equal(budget.reserve('hello', 50), true);
  assert.equal(budget.reserve('hello', 50), false);
});
