function startCatalogIndexWorker() {
  if (process.env.CATALOG_INDEX_WORKER !== 'true') return () => {};

  const base = process.env.CATALOG_FEED_URL?.replace(/\/$/, '');
  const key = process.env.CATALOG_FEED_KEY;
  if (!base || !key || key.length < 32) {
    console.error('Catalog index worker requires CATALOG_FEED_URL and CATALOG_FEED_KEY');
    return () => {};
  }

  let stopped = false;
  let timer;
  async function request(action, body) {
    const response = await fetch(base + '/internal/catalog/index/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Catalog-Key': key },
      signal: AbortSignal.timeout(5000),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`index ${action}: HTTP ${response.status}`);
    return response.status === 204 ? null : response.json();
  }

  async function run() {
    try {
      for (let count = 0; count < 10 && !stopped; count++) {
        const job = await request('claim');
        if (!job) break;

        let success = false;
        try {
          await updateIndex(job);
          success = true;
        } catch {
          console.warn(`Catalog index update failed for ${job.kind}/${job.publicId}; queued for retry`);
        }
        const { resourceId, revision, leaseToken } = job;
        await request('result', { resourceId, revision, leaseToken, success });
        if (!success) break;
      }
    } catch (error) {
      console.warn('Catalog index worker:', error.message);
    } finally {
      if (!stopped) timer = setTimeout(run, 30000);
    }
  }

  timer = setTimeout(run, 0);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

async function updateIndex(job) {
  const meeting = job.kind === 'meeting';
  if (!meeting && job.kind !== 'journal') throw new Error('Unknown catalog kind');
  const vectors = meeting ? require('../util/vectorStore') : require('../util/vectorStoreJournals');
  if (!job.resource) {
    const collection = await vectors.initCollection();
    await collection.delete({ ids: [String(job.publicId)] });
    return;
  }

  const resource = job.resource;
  let keywords = [];
  try {
    const parsed = JSON.parse(resource.keywords || '[]');
    if (Array.isArray(parsed)) keywords = parsed.filter(keyword => typeof keyword === 'string');
  } catch {
    // Imported resources can have non-JSON keywords.
  }
  const deadline = resource.deadline?.trim();
  const timestamp = deadline?.length === 10 ? Date.parse(deadline + 'T23:59:59.999+08:00') : Date.parse(deadline);
  const row = {
    id: job.publicId,
    title: resource.title,
    ccfLevel: /^[ABC]$/.test(resource.ccfLevel) ? 'CCF ' + resource.ccfLevel : resource.ccfLevel,
    category: resource.category || '',
    keywords,
    shortTitle: resource.shortTitle || '',
    publisher: resource.publisher || '',
    impactFactor: resource.impactFactor || '',
    ddlTimestamp: Number.isFinite(timestamp) ? timestamp : 0
  };
  if (meeting) await vectors.batchIndex([row]);
  else await vectors.batchIndexJournals([row]);
}

module.exports = { startCatalogIndexWorker };
