// ScholarFlow mini-program adapter. Dry run by default; use --apply explicitly.
// Run from the UAAS backend root: node scripts/frontend-agentic-rag-adapter.js <frontend-path>
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const root = path.resolve(args.find(arg => arg !== '--apply') || path.join(__dirname, '../../yunxiaohui-main'));
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const replaceOnce = (source, oldText, newText, file) => {
  if (source.split(oldText).length !== 2) throw new Error(`Expected exactly one matching block in ${file}; nothing was changed.`);
  return source.replace(oldText, () => newText);
};

const oldApi = `export function getPersonalizedRecommendRequest() {
  return createRequest({ url: '/recommend/personalized', needLogin: false })
}`;
const newApi = `export function getPersonalizedRecommendRequest(query = '') {
  const q = typeof query === 'string' ? query.trim().slice(0, 1000) : ''
  return createRequest({
    url: '/recommend/personalized',
    method: 'GET',
    data: q ? { q } : {},
    needLogin: Boolean(q),
    timeout: 60000,
    loading: false
  })
}`;

// This replaces only the dedicated recommendation page, not the index/home page.
const page = String.raw`import {
  getPersonalizedRecommendRequest,
  getJournalsPersonalizedRequest,
  getMeetingsListRequest,
  getJournalsListRequest
} from '../../api/main'

const asArray = value => Array.isArray(value) ? value : []
const requestResult = async request => {
  try {
    const res = await request()
    if (!res || !Array.isArray(res.data)) throw new Error('响应格式错误')
    return { ok: true, data: res.data }
  } catch (err) {
    return { ok: false, data: [], error: err }
  }
}
const formatDeadline = timestamp => {
  const value = Number(timestamp)
  if (!Number.isFinite(value) || value <= 0) return '待公布'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '待公布'
  const pad = n => String(n).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}
const mergeRecommendations = (records, catalog, type) => {
  const list = asArray(catalog)
  const catalogMap = new Map(list.map(item => [String(item.id), item]))
  const seen = new Set()
  return asArray(records).filter(item => {
    if (!item || item.id == null || seen.has(String(item.id))) return false
    seen.add(String(item.id))
    return true
  }).map(rec => {
    const full = catalogMap.get(String(rec.id)) || {}
    const item = { ...full, ...rec }
    const deadline = type === 'meeting' ? formatDeadline(item.ddlTimestamp) : (item.ddlNote || '滚动出版')
    return {
      ...item,
      id: rec.id,
      item_id: rec.id,
      item_type: type,
      type: type === 'meeting' ? 'conference' : 'journal',
      listKey: type + ':' + String(rec.id),
      ddl: deadline,
      reason: rec.reason || '根据研究方向推荐'
    }
  })
}

Page({
  data: {
    recommendations: [],
    statusBarHeight: 20,
    loading: true,
    query: '',
    submittedQuery: '',
    mode: 'default',
    errorMessage: '',
    partialMessage: ''
  },
  onLoad() {
    const systemInfo = wx.getSystemInfoSync()
    this.setData({ statusBarHeight: systemInfo.statusBarHeight })
    this._requestId = 0
    this._catalog = { meetings: [], journals: [] }
    this.loadRecommendations()
  },
  onUnload() { this._requestId++ },
  onQueryInput(e) { this.setData({ query: String(e.detail.value || '').slice(0, 1000) }) },
  onExampleTap(e) {
    this.setData({ query: e.currentTarget.dataset.query })
  },
  onSearch() {
    const q = this.data.query.trim()
    if (!q) return wx.showToast({ title: '请输入研究方向', icon: 'none' })
    if (this.data.loading && this.data.mode === 'search') return
    this.loadRecommendations(q)
  },
  onReset() {
    this.setData({ query: '' })
    this.loadRecommendations()
  },
  onRetry() { this.loadRecommendations(this.data.submittedQuery) },
  async loadRecommendations(query = '') {
    const q = String(query || '').trim().slice(0, 1000)
    const requestId = ++this._requestId
    const searchMode = Boolean(q)
    this.setData({
      mode: searchMode ? 'search' : 'default', submittedQuery: q,
      loading: true, errorMessage: '', partialMessage: '', recommendations: []
    })
    try {
      // Queries never reuse the old course-based recommendation cache.
      // Catalogs may be reused only for detail enrichment, not for ranking.
      const meetingCatalog = this._catalog.meetings.length
        ? Promise.resolve({ ok: true, data: this._catalog.meetings })
        : requestResult(() => getMeetingsListRequest())
      const tasks = [requestResult(() => getPersonalizedRecommendRequest(q)), meetingCatalog]
      if (!searchMode) {
        tasks.push(requestResult(() => getJournalsPersonalizedRequest()))
        tasks.push(this._catalog.journals.length
          ? Promise.resolve({ ok: true, data: this._catalog.journals })
          : requestResult(() => getJournalsListRequest()))
      }
      const [meetings, allMeetings, journals, allJournals] = await Promise.all(tasks)
      if (requestId !== this._requestId) return
      if (allMeetings.ok) this._catalog.meetings = allMeetings.data
      if (allJournals && allJournals.ok) this._catalog.journals = allJournals.data
      const meetingItems = meetings.ok ? mergeRecommendations(meetings.data, this._catalog.meetings, 'meeting') : []
      const journalItems = journals && journals.ok ? mergeRecommendations(journals.data, this._catalog.journals, 'journal') : []
      if (!meetings.ok && (searchMode || !journals || !journals.ok)) {
        this.setData({ errorMessage: '推荐请求失败，请检查登录状态和网络后重试' })
        return
      }
      const partialMessage = !meetings.ok ? '会议推荐暂不可用' : (!searchMode && journals && !journals.ok ? '期刊推荐暂不可用' : '')
      this.setData({ recommendations: [...meetingItems, ...journalItems], partialMessage })
    } catch (_) {
      if (requestId === this._requestId) this.setData({ errorMessage: '推荐请求失败，请稍后重试' })
    } finally {
      if (requestId === this._requestId) this.setData({ loading: false })
    }
  },
  onItemTap(e) {
    const item = e.currentTarget.dataset.item
    if (!item || item.item_id == null) return
    const fullItem = {
      ...item, id: item.item_id,
      type: item.item_type === 'meeting' ? 'conference' : 'journal',
      ccfLevelCode: item.ccfLevelCode || (item.ccfLevel || '').slice(-1),
      isRecommended: true
    }
    const page = item.item_type === 'meeting' ? 'meetings-detail' : 'journals-detail'
    wx.navigateTo({ url: '/pages/' + page + '/index?item=' + encodeURIComponent(JSON.stringify(fullItem)) })
  },
  goBack() { wx.navigateBack() }
})
`;

const panel = `  <view class="agent-search-panel">
    <view class="agent-search-title">智能会议检索</view>
    <view class="agent-search-subtitle">输入研究方向或投稿要求，查找相关会议。</view>
    <textarea class="agent-query" value="{{query}}" bindinput="onQueryInput" maxlength="1000"
      placeholder="例如：域泛化语义分割，CCF B 类以上会议" auto-height="true" />
    <view class="agent-examples">
      <text bindtap="onExampleTap" data-query="计算机视觉 CCF B 类以上会议">计算机视觉</text>
      <text bindtap="onExampleTap" data-query="高光谱遥感图像分类与分割会议">遥感图像</text>
    </view>
    <view class="agent-actions">
      <button class="agent-submit" bindtap="onSearch" loading="{{loading && mode === 'search'}}" disabled="{{loading && mode === 'search'}}">智能检索</button>
      <button class="agent-reset" bindtap="onReset">个性化推荐</button>
    </view>
    <view wx:if="{{submittedQuery}}" class="agent-active-query">当前检索：{{submittedQuery}}</view>
  </view>
  <view wx:if="{{partialMessage && !loading}}" class="agent-notice">{{partialMessage}}</view>
  <view wx:if="{{loading}}" class="loading-wrap">
    <text>{{mode === 'search' ? '正在检索并评估会议候选，请稍候…' : '正在加载个性化推荐…'}}</text>
  </view>
  <view wx:elif="{{errorMessage}}" class="empty-wrap">
    <text class="empty-text">{{errorMessage}}</text>
    <button class="agent-retry" bindtap="onRetry">重新加载</button>
  </view>`;

const css = `
/* ScholarFlow Agentic RAG search panel */
.agent-search-panel { background: #fff; margin: 20rpx 24rpx; padding: 26rpx; border-radius: 18rpx; box-shadow: 0 5rpx 18rpx rgba(30,55,85,.06); }
.agent-search-title { font-size: 34rpx; font-weight: 650; color: #21384f; }
.agent-search-subtitle { font-size: 25rpx; color: #657487; margin: 10rpx 0 20rpx; line-height: 1.55; }
.agent-query { width: 100%; box-sizing: border-box; min-height: 130rpx; padding: 20rpx; border-radius: 12rpx; border: 1rpx solid #cbd8e5; background: #f7fafc; font-size: 28rpx; line-height: 1.6; color: #263b50; }
.agent-examples { display: flex; flex-wrap: wrap; gap: 12rpx; margin: 18rpx 0; }
.agent-examples text { background: #eaf2fb; color: #285e92; border-radius: 24rpx; padding: 8rpx 18rpx; font-size: 24rpx; }
.agent-actions { display: flex; gap: 14rpx; }
.agent-actions button { flex: 1; margin: 0; font-size: 26rpx; border-radius: 12rpx; line-height: 2.8; }
.agent-submit { color: #fff; background: #2b67a1; }
.agent-submit[disabled] { color: #fff; background: #8da6be; }
.agent-reset { color: #285e92; background: #eef3f8; }
.agent-actions button::after, .agent-retry::after { border: 0; }
.agent-active-query { color: #556b80; margin-top: 16rpx; font-size: 24rpx; overflow-wrap: anywhere; }
.agent-notice { margin: 12rpx 24rpx; padding: 16rpx; background: #fff5e1; border-radius: 10rpx; color: #795919; font-size: 25rpx; }
.agent-retry { color: #285e92; background: #eaf2fb; font-size: 26rpx; margin-top: 20rpx; }
`;

const changes = new Map();
const api = read('api/main.js');
changes.set('api/main.js', replaceOnce(api, oldApi, newApi, 'api/main.js'));
const originalPage = read('pages/recommend/index.js');
if (!originalPage.includes('getPersonalizedRecommendRequest') || !originalPage.includes('recommendDataLoaded') || !originalPage.includes('onItemTap(e)')) {
  throw new Error('Recommendation page differs from the inspected version; nothing was changed.');
}
changes.set('pages/recommend/index.js', page);
let wxml = read('pages/recommend/index.wxml');
wxml = replaceOnce(wxml, '  <view wx:if="{{loading}}" class="loading-wrap">\n    <text>加载中...</text>\n  </view>', panel, 'index.wxml');
wxml = replaceOnce(wxml, 'wx:key="id"', 'wx:key="listKey"', 'index.wxml');
wxml = replaceOnce(wxml, '<text class="empty-text">暂无推荐内容</text>', '<text class="empty-text">{{mode === \'search\' ? \'未找到符合条件的会议，请尝试调整查询\' : \'暂无推荐内容\'}}</text>', 'index.wxml');
wxml = replaceOnce(wxml, '<view wx:if="{{item.deadlineNote}}" class="card-deadline">{{item.deadlineNote}}</view>', '<view wx:if="{{item.deadlineNote || item.ddl}}" class="card-deadline">{{item.deadlineNote || item.ddl}}</view>', 'index.wxml');
changes.set('pages/recommend/index.wxml', wxml);
const originalCss = read('pages/recommend/index.wxss');
if (originalCss.includes('.agent-search-panel')) throw new Error('Search panel CSS is already present. Nothing was changed.');
changes.set('pages/recommend/index.wxss', originalCss + '\n' + css);

// Validate the page JavaScript in a mini-program-shaped sandbox without API calls.
let pageDefinition;
const calls = [];
let simulateFailure = false;
const mocks = {
  getPersonalizedRecommendRequest: async q => { calls.push(['meeting', q]); if (simulateFailure) throw new Error('mock timeout'); return { data: [{ id: '1', title: 'Meeting', reason: 'Matched', ddlTimestamp: 1893456000000 }] }; },
  getJournalsPersonalizedRequest: async () => { calls.push(['journal']); return { data: [{ id: 1, title: 'Journal' }] }; },
  getMeetingsListRequest: async () => ({ data: [{ id: 1, title: 'Meeting', officialUrl: 'https://example.org' }] }),
  getJournalsListRequest: async () => ({ data: [] })
};
vm.runInNewContext(page.replace(/import\s*\{[\s\S]*?\}\s*from\s*['"]\.\.\/\.\.\/api\/main['"]/, 'const { getPersonalizedRecommendRequest, getJournalsPersonalizedRequest, getMeetingsListRequest, getJournalsListRequest } = mocks'), { mocks, Page: value => { pageDefinition = value; } });
if (!pageDefinition || typeof pageDefinition.onSearch !== 'function' || typeof pageDefinition.onItemTap !== 'function') throw new Error('Page validation failed.');
async function main() {
const instance = { ...pageDefinition, data: { ...pageDefinition.data }, _requestId: 0, _catalog: { meetings: [], journals: [] }, setData(delta) { Object.assign(this.data, delta); } };
await instance.loadRecommendations();
if (instance.data.recommendations.length !== 2 || instance.data.recommendations[0].officialUrl !== 'https://example.org' || instance.data.recommendations[0].listKey === instance.data.recommendations[1].listKey) throw new Error('Default recommendation merge test failed');
calls.length = 0;
await instance.loadRecommendations('语义分割 CCF B 类以上');
if (calls.length !== 1 || calls[0][1] !== '语义分割 CCF B 类以上' || instance.data.recommendations.length !== 1 || instance.data.mode !== 'search') throw new Error('Explicit meeting query test failed');
simulateFailure = true;
await instance.loadRecommendations('测试错误');
if (!instance.data.errorMessage || instance.data.loading) throw new Error('Error/retry state test failed');
console.log('Mock page tests passed: default merge, explicit query, error state.');
console.log('Frontend root:', root);
for (const name of changes.keys()) console.log('Validated:', name);
if (!apply) {
  console.log('Dry-run successful; no files written. Add --apply to install these changes.');
} else {
  const backup = path.join(root, '.agentic-rag-backup-' + Date.now());
  for (const name of changes.keys()) {
    const dest = path.join(backup, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(root, name), dest);
  }
  for (const [name, source] of changes) fs.writeFileSync(path.join(root, name), source, 'utf8');
  console.log('Applied four files; originals backed up to:', backup);
}
}
main().catch(err => { console.error(err.message); process.exitCode = 1; });
