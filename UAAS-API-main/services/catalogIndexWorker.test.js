const assert = require('node:assert/strict');
const test = require('node:test');

test('reports upserts, deletions and retryable vector failures', { timeout: 5000 }, async t => {
  const effects = [];
  const meetingModule = require.resolve('../util/vectorStore');
  const journalModule = require.resolve('../util/vectorStoreJournals');
  const oldFetch = global.fetch;
  const env = ['CATALOG_INDEX_WORKER', 'CATALOG_FEED_URL', 'CATALOG_FEED_KEY'];
  const original = new Map(env.map(key => [key, process.env[key]]));
  let stop = () => {};
  t.after(() => {
    stop();
    global.fetch = oldFetch;
    delete require.cache[meetingModule];
    delete require.cache[journalModule];
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  require.cache[meetingModule] = { exports: {
    batchIndex: async rows => effects.push(['upsert', rows[0].id, rows[0].title])
  } };
  require.cache[journalModule] = { exports: {
    initCollection: async () => ({ delete: async request => effects.push(['delete', request.ids[0]]) }),
    batchIndexJournals: async () => { throw new Error('Chroma unavailable'); }
  } };
  const resource = { title: 'New title', ccfLevel: 'A' };
  const jobs = [
    { resourceId: 19, publicId: 3, revision: 2, leaseToken: 'first', kind: 'meeting', resource },
    { resourceId: 20, publicId: 4, revision: 1, leaseToken: 'second', kind: 'journal', resource: null },
    { resourceId: 21, publicId: 5, revision: 1, leaseToken: 'third', kind: 'journal', resource }
  ];
  const results = [];
  let done;
  const completed = new Promise(resolve => { done = resolve; });
  global.fetch = async (url, options) => {
    if (url.endsWith('/claim')) return { ok: true, status: 200, json: async () => jobs.shift() };
    results.push(JSON.parse(options.body));
    if (results.length === 3) done();
    return { ok: true, status: 204 };
  };
  process.env.CATALOG_INDEX_WORKER = 'true';
  process.env.CATALOG_FEED_URL = 'http://127.0.0.1:8088';
  process.env.CATALOG_FEED_KEY = 'test-worker-key-with-at-least-32-bytes';
  stop = require('./catalogIndexWorker').startCatalogIndexWorker();
  await completed;
  stop();
  assert.deepEqual(effects, [['upsert', 3, 'New title'], ['delete', '4']]);
  assert.deepEqual(results.map(({ resourceId, revision, leaseToken, success }) =>
    [resourceId, revision, leaseToken, success]), [
    [19, 2, 'first', true], [20, 1, 'second', true], [21, 1, 'third', false]
  ]);
});
