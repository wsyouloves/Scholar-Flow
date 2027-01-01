import {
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
