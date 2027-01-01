import {
  getMeetingsListRequest,
  getPersonalizedRecommendRequest,
  getFavoritesRequest,
  addFavoriteRequest,
  removeFavoriteRequest,
  reportEventRequest
} from '../../api/main'

Page({
  data: {
    meetings: [],
    filteredMeetings: [],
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
    if (!await this.loadMeetingsFromServer()) return;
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
        type: f.item_type === 'meeting' ? 'conference' : f.item_type,
        title: f.title,
        ccfLevel: f.ccfLevel,
        category: f.category,
        ddl: f.ddlNote || '',
        ddlTimestamp: f.ddlTimestamp,
        favRecordId: f.id
      }));
      this.setData({ collectedItems });
    } catch (e) {
      // Fallback to local storage
      const stored = wx.getStorageSync('collectedItems') || [];
      this.setData({ collectedItems: stored });
    }
  },

  async syncCollectedStatus() {
    await this.loadCollectedData();
    const collectedItems = this.data.collectedItems;
    const updatedMeetings = this.data.meetings.map(meeting => {
      const isCollected = collectedItems.some(col => col.id === meeting.id && col.type === meeting.type);
      return { ...meeting, isCollected };
    });
    this.setData({ meetings: updatedMeetings });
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
  initMeetingsData(meetingsData) {
    const meetings = meetingsData.map(meeting => {
      // 1. 安全处理时间戳（防 undefined, 防字符串, 防 10 位秒级）
      let ts = Number(meeting.ddlTimestamp);
      if (!ts || isNaN(ts)) {
        ts = Date.now(); // 兜底：如果没传时间，默认当前时间（或者你自定义）
      } else if (ts < 10000000000) {
        ts = ts * 1000; // 如果是 10 位秒级时间戳，转成 13 位毫秒
      }

      // 2. 生成 Date 对象
      const ddlDate = new Date(ts);

      // 3. 强制转换为北京时间 (UTC+8) 并格式化，彻底摆脱手机系统时区影响
      const formatter = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
      
      // 小程序环境 Intl 格式化出来的通常是 "2026/12/25 23:59" 格式
      // 我们把斜杠替换为横杠，变成 "2026-12-25 23:59"
      let ddlStr = formatter.format(ddlDate).replace(/\//g, '-');

      // 4. 打印出来核对（极其重要！）
      console.log(`【会议名】: ${meeting.title} | 【原始时间戳】: ${meeting.ddlTimestamp} | 【最终显示】: ${ddlStr}`);

      const isCollected = this.data.collectedItems.some(item => item.id === meeting.id && item.type === 'conference');
      const isRecommended = this.data.recommendations.some(rec => rec.id === meeting.id);
      
      return {
        ...meeting,
        ddl: ddlStr,
        countdown: this.calcCountdown(ts), // 倒计时也用安全转换后的 ts
        isCollected: isCollected,
        isRecommended: isRecommended,
        type: 'conference',
      };
    });
    this.setData({ meetings, filteredMeetings: meetings });
  },
  // initMeetingsData(meetingsData) {
  //   const meetings = meetingsData.map(meeting => {
  //     const ddlDate = new Date(meeting.ddlTimestamp);
  //     const ddlStr = `${ddlDate.getFullYear()}-${String(ddlDate.getMonth() + 1).padStart(2, '0')}-${String(ddlDate.getDate()).padStart(2, '0')} ${String(ddlDate.getHours()).padStart(2, '0')}:${String(ddlDate.getMinutes()).padStart(2, '0')}`;
  //     const isCollected = this.data.collectedItems.some(item => item.id === meeting.id && item.type === 'conference');
  //     const isRecommended = this.data.recommendations.some(rec => rec.id === meeting.id);
  //     return {
  //       ...meeting,
  //       ddl: ddlStr,
  //       countdown: this.calcCountdown(meeting.ddlTimestamp),
  //       isCollected: isCollected,
  //       isRecommended: isRecommended,
  //       type: 'conference',
  //     };
  //   });
  //   this.setData({ meetings, filteredMeetings: meetings });
  // },

  async loadMeetingsFromServer() {
    const request = (this.catalogRequest || 0) + 1;
    this.catalogRequest = request;
    try {
      const res = await getMeetingsListRequest();
      if (request !== this.catalogRequest || !Array.isArray(res.data)) return false;
      this.initMeetingsData(res.data);
      this.setData({ recommendations: this.catalogRecommendations(this.data.recommendations) });
      this.applyAllFilters();
      return true;
    } catch (e) {
      console.error('获取会议列表失败:', e);
      return false;
    }
  },

  catalogRecommendations(records) {
    const catalog = new Map(this.data.meetings.map(item => [String(item.id), item]));
    return records.flatMap(record => {
      const item = catalog.get(String(record.id));
      return item ? [{ ...item, reason: record.reason }] : [];
    });
  },

  async loadRecommendations() {
    // 优先从缓存读取
    const cached = wx.getStorageSync('meetingRecommendations')
    if (cached && cached.length && wx.getStorageSync('recommendDataLoaded')) {
      const recs = this.catalogRecommendations(cached);
      this.setData({ recommendations: recs });
      this.updateRecommendedStatus();
      return;
    }
    
    // 无缓存时重新请求
    try {
      const res = await getPersonalizedRecommendRequest();
      if (res.data) {
        const recs = this.catalogRecommendations(res.data);
        this.setData({ recommendations: recs });
        this.updateRecommendedStatus();
      }
    } catch (e) {
      console.error('获取会议推荐失败', e);
    }
  },

  updateRecommendedStatus() {
    const { meetings, recommendations } = this.data;
    if (!meetings.length) return;
    const recommendedIds = new Set(recommendations.map(rec => rec.id));
    const updatedMeetings = meetings.map(meeting => ({
      ...meeting, isRecommended: recommendedIds.has(meeting.id)
    }));
    this.setData({ meetings: updatedMeetings });
    this.applyAllFilters();
  },

  onRecommendTap(e) {
    const item = e.currentTarget.dataset.item;
    this.reportEvent('click_recommend', { meeting_id: item.id, title: item.title });
    wx.navigateTo({
      url: `/pages/meetings-detail/index?item=${encodeURIComponent(JSON.stringify(item))}`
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
    // 会议类型统一为 'conference'，但收藏记录中是 'meeting'
    const index = collectedItems.findIndex(item => item.id === id && item.type === 'conference');

    if (index === -1) {
      // Add to favorites on server
      try {
        const itemType = type === 'conference' ? 'meeting' : 'journal';
        await addFavoriteRequest({ item_type: itemType, item_id: id });
        wx.showToast({ title: '收藏成功', icon: 'success', duration: 1000 });
        this.reportEvent('collect', { meeting_id: id });
      } catch (e) {
        wx.showToast({ title: '收藏失败', icon: 'none' });
        return;
      }
    } else {
      // Remove from favorites on server
      const favRecordId = collectedItems[index].favRecordId;
      if (favRecordId) {
        try {
          await removeFavoriteRequest(favRecordId);
          wx.showToast({ title: '已取消收藏', icon: 'none', duration: 1000 });
          this.reportEvent('uncollect', { meeting_id: id });
        } catch (e) {
          wx.showToast({ title: '取消失败，请重试', icon: 'none' });
          return;
        }
      }
    }

    // Refresh favorites from server
    await this.syncCollectedStatus();
  },

  calcCountdown(timestamp) {
    const now = Date.now();
    const diff = timestamp - now;
    if (diff <= 0) return '已截止';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    if (days > 0) return `${String(days).padStart(2, '0')}d ${String(hours).padStart(2, '0')}h`;
    return `${String(hours).padStart(2, '0')}h`;
  },

  startCountdownTimer() {
    const timerId = setInterval(() => {
      const { meetings } = this.data;
      const updatedMeetings = meetings.map(meeting => ({
        ...meeting, countdown: this.calcCountdown(meeting.ddlTimestamp)
      }));
      this.setData({ meetings: updatedMeetings });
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
    const { meetings, searchKeyword, selectedCategories, selectedCCFLevel } = this.data;
    let filtered = [...meetings];
    if (searchKeyword.trim()) {
      const kw = searchKeyword.trim().toLowerCase();
      filtered = filtered.filter(meeting => meeting.title.toLowerCase().includes(kw));
    }
    if (selectedCategories.length > 0) {
      filtered = filtered.filter(meeting => selectedCategories.includes(meeting.category));
    }
    if (selectedCCFLevel) {
      filtered = filtered.filter(meeting => meeting.ccfLevel === selectedCCFLevel);
    }
    this.setData({ filteredMeetings: filtered });
  },

  onMeetingTap(e) {
    const item = e.currentTarget.dataset.item;
    this.reportEvent('click_meeting', { meeting_id: item.id, title: item.title });
    wx.navigateTo({
      url: `/pages/meetings-detail/index?item=${encodeURIComponent(JSON.stringify(item))}`
    });
  }
});
