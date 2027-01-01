import {
  getJournalsListRequest,
  getJournalsPersonalizedRequest,
  getFavoritesRequest,
  addFavoriteRequest,
  removeFavoriteRequest,
  reportEventRequest
} from '../../api/main'

Page({
  data: {
    journals: [],
    filteredJournals: [],
    searchKeyword: '',
    categories: [
      '计算机体系结构', '计算机网络', '网络与信息安全', '软件工程',
      '数据库/数据挖掘', '计算机科学理论', '计算机图形学与多媒体',
      '人工智能', '人机交互与普适计算', '交叉/综合/新兴'
    ],
    selectedCategories: [],
    showCategoryFilter: false,
    ccfLevels: ['CCF A', 'CCF B', 'CCF C', 'CCF N'],
    selectedCCFLevel: '',
    showCCFFilter: false,
    groupedCategories: [],
    letterList: [],
    categoryScrollIntoView: '',
    categorySelectedMap: {},
    timerId: null,
    statusBarHeight: 20,
    collectedItems: [],
    recommendations: []
  },

  onLoad() {
    const systemInfo = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: systemInfo.statusBarHeight });

    this.startCountdownTimer();
    this.buildCategoryGroups();
    this.initCategorySelectedMap();
  },

  onShow() {
    return this.refreshCatalog();
  },

  async onPullDownRefresh() {
    try {
      await this.refreshCatalog();
    } finally {
      wx.stopPullDownRefresh();
    }
  },

  async refreshCatalog() {
    if (!await this.loadJournalsFromServer()) return;
    this.syncCollectedStatus();
    this.loadRecommendations();
  },

  onUnload() {
    if (this.data.timerId) {
      clearInterval(this.data.timerId);
    }
  },

  // Load favorites from server
  async loadCollectedData() {
    try {
      const res = await getFavoritesRequest();
      const collectedItems = (res.data || []).map(f => ({
        id: f.item_id,
        type: f.item_type,
        title: f.title,
        ccfLevel: f.ccfLevel,
        category: f.category,
        favRecordId: f.id
      }));
      this.setData({ collectedItems });
    } catch (e) {
      const stored = wx.getStorageSync('collectedItems') || [];
      this.setData({ collectedItems: stored });
    }
  },

  async syncCollectedStatus() {
    await this.loadCollectedData();
    const collectedItems = this.data.collectedItems;
    const updatedJournals = this.data.journals.map(journal => {
      const isCollected = collectedItems.some(col => col.id === journal.id && col.type === 'journal');
      return { ...journal, isCollected };
    });
    this.setData({ journals: updatedJournals });
    this.applyAllFilters();
  },

  initCategorySelectedMap() {
    const map = {};
    this.data.categories.forEach(cat => { map[cat] = false; });
    this.setData({ categorySelectedMap: map });
  },

  toggleCategory(e) {
    const category = e.currentTarget.dataset.category;
    const newMap = { ...this.data.categorySelectedMap };
    newMap[category] = !newMap[category];
    const selected = Object.keys(newMap).filter(key => newMap[key] === true);
    this.setData({ categorySelectedMap: newMap, selectedCategories: selected });
  },

  resetCategories() {
    const map = {};
    this.data.categories.forEach(cat => { map[cat] = false; });
    this.setData({ categorySelectedMap: map, selectedCategories: [] });
  },

  buildCategoryGroups() {
    const letterMap = {
      '计算机体系结构': 'J', '计算机网络': 'J', '网络与信息安全': 'W',
      '软件工程': 'R', '数据库/数据挖掘': 'S', '计算机科学理论': 'J',
      '计算机图形学与多媒体': 'J', '人工智能': 'R',
      '人机交互与普适计算': 'R', '交叉/综合/新兴': 'J'
    };
    const groups = {};
    this.data.categories.forEach(cat => {
      const letter = letterMap[cat] || 'Q';
      if (!groups[letter]) groups[letter] = [];
      groups[letter].push(cat);
    });
    const grouped = Object.keys(groups).sort().map(letter => ({
      letter, items: groups[letter]
    }));
    this.setData({ groupedCategories: grouped, letterList: grouped.map(g => g.letter) });
  },

  onCategoryLetterTap(e) {
    const letter = e.currentTarget.dataset.letter;
    this.setData({ categoryScrollIntoView: `group-${letter}` });
    setTimeout(() => { this.setData({ categoryScrollIntoView: '' }); }, 500);
  },

  initJournalsData(data) {
    const journals = data.map(journal => {
      const isCollected = this.data.collectedItems.some(item => item.id === journal.id && item.type === 'journal');
      const isRecommended = this.data.recommendations.some(rec => rec.id === journal.id);
      const defaultDdl = new Date();
      defaultDdl.setDate(defaultDdl.getDate() + 30);
      return {
        ...journal,
        ddl: journal.ddlNote || '滚动出版',
        ddlTimestamp: journal.ddlTimestamp || defaultDdl.getTime(),
        countdown: journal.countdown || '长期征稿',
        isCollected,
        isRecommended,
        type: 'journal'
      };
    });
    this.setData({ journals, filteredJournals: journals });
  },

  async loadJournalsFromServer() {
    const request = (this.catalogRequest || 0) + 1;
    this.catalogRequest = request;
    try {
      const res = await getJournalsListRequest();
      if (request !== this.catalogRequest || !Array.isArray(res.data)) return false;
      this.initJournalsData(res.data);
      this.setData({ recommendations: this.catalogRecommendations(this.data.recommendations) });
      this.applyAllFilters();
      return true;
    } catch (e) {
      console.error('获取期刊列表失败:', e);
      return false;
    }
  },

  catalogRecommendations(records) {
    const catalog = new Map(this.data.journals.map(item => [String(item.id), item]));
    return records.flatMap(record => {
      const item = catalog.get(String(record.id));
      return item ? [{ ...item, reason: record.reason }] : [];
    });
  },

  async loadRecommendations() {
    // 优先从缓存读取
    const cached = wx.getStorageSync('journalRecommendations')
    if (cached && cached.length && wx.getStorageSync('recommendDataLoaded')) {
      const recs = this.catalogRecommendations(cached);
      this.setData({ recommendations: recs });
      this.updateRecommendedStatus();
      return;
    }
    
    // 无缓存时重新请求
    try {
      const res = await getJournalsPersonalizedRequest();
      if (res.data) {
        const recs = this.catalogRecommendations(res.data);
        this.setData({ recommendations: recs });
        this.updateRecommendedStatus();
      }
    } catch (e) {
      console.error('获取期刊推荐失败', e);
    }
  },

  updateRecommendedStatus() {
    const { journals, recommendations } = this.data;
    if (!journals.length) return;
    const recommendedIds = new Set(recommendations.map(rec => rec.id));
    const updatedJournals = journals.map(j => ({
      ...j, isRecommended: recommendedIds.has(j.id)
    }));
    this.setData({ journals: updatedJournals });
    this.applyAllFilters();
  },

  onRecommendTap(e) {
    const item = e.currentTarget.dataset.item;
    this.reportEvent('click_recommend_journal', { journal_id: item.id, title: item.title });
    wx.navigateTo({
      url: `/pages/journals-detail/index?item=${encodeURIComponent(JSON.stringify(item))}`
    });
  },

  reportEvent(event_name, extra = {}) {
    reportEventRequest({ event_name, ...extra, timestamp: Date.now() }).catch(() => {});
  },

  // Toggle favorite — server-side
  async toggleCollect(e) {
    const id = Number(e.currentTarget.dataset.id);
    const type = e.currentTarget.dataset.type;
    const collectedItems = this.data.collectedItems;
    const index = collectedItems.findIndex(item => item.id === id && item.type === 'journal');

    if (index === -1) {
      try {
        await addFavoriteRequest({ item_type: 'journal', item_id: id });
        wx.showToast({ title: '收藏成功', icon: 'success', duration: 1000 });
        this.reportEvent('collect_journal', { journal_id: id });
      } catch (e) {
        wx.showToast({ title: '收藏失败', icon: 'none' });
        return;
      }
    } else {
      const favRecordId = collectedItems[index].favRecordId;
      if (favRecordId) {
        try {
          await removeFavoriteRequest(favRecordId);
          wx.showToast({ title: '已取消收藏', icon: 'none', duration: 1000 });
          this.reportEvent('uncollect_journal', { journal_id: id });
        } catch (e) {
          wx.showToast({ title: '取消失败，请重试', icon: 'none' });
          return;
        }
      }
    }

    await this.syncCollectedStatus();
  },

  calcCountdown(timestamp) {
    const now = Date.now();
    const diff = timestamp - now;
    if (diff <= 0) return '征稿中';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    if (days > 0) return `${String(days).padStart(2, '0')}d ${String(hours).padStart(2, '0')}h`;
    return `${String(hours).padStart(2, '0')}h`;
  },

  startCountdownTimer() {
    const timerId = setInterval(() => {
      const { journals } = this.data;
      const updatedJournals = journals.map(journal => ({
        ...journal,
        countdown: journal.ddlTimestamp ? this.calcCountdown(journal.ddlTimestamp) : '长期征稿'
      }));
      this.setData({ journals: updatedJournals });
      this.applyAllFilters();
    }, 1000);
    this.setData({ timerId });
  },

  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value });
    this.applyAllFilters();
  },

  toggleCategoryFilter() {
    this.setData({ showCategoryFilter: !this.data.showCategoryFilter, showCCFFilter: false });
  },
  onCloseCategoryFilter() {
    this.setData({ showCategoryFilter: false });
  },
  applyCategoryFilter() {
    this.setData({ showCategoryFilter: false });
    this.applyAllFilters();
  },

  toggleCCFFilter() {
    this.setData({ showCCFFilter: !this.data.showCCFFilter, showCategoryFilter: false });
  },
  onCloseCCFFilter() {
    this.setData({ showCCFFilter: false });
  },
  selectCCFLevel(e) {
    this.setData({ selectedCCFLevel: e.currentTarget.dataset.level });
  },
  resetCCFLevel() {
    this.setData({ selectedCCFLevel: '' });
  },
  applyCCFFilter() {
    this.setData({ showCCFFilter: false });
    this.applyAllFilters();
  },

  applyAllFilters() {
    const { journals, searchKeyword, selectedCategories, selectedCCFLevel } = this.data;
    let filtered = [...journals];
    if (searchKeyword.trim()) {
      const kw = searchKeyword.trim().toLowerCase();
      filtered = filtered.filter(journal =>
        journal.title.toLowerCase().includes(kw) ||
        (journal.shortTitle && journal.shortTitle.toLowerCase().includes(kw))
      );
    }
    if (selectedCategories.length > 0) {
      filtered = filtered.filter(journal => selectedCategories.includes(journal.category));
    }
    if (selectedCCFLevel) {
      filtered = filtered.filter(journal => journal.ccfLevel === selectedCCFLevel);
    }
    this.setData({ filteredJournals: filtered });
  },

  onJournalTap(e) {
    const item = e.currentTarget.dataset.item;
    this.reportEvent('click_journal', { journal_id: item.id, title: item.title });
    wx.navigateTo({
      url: `/pages/journals-detail/index?item=${encodeURIComponent(JSON.stringify(item))}`
    });
  }
});
