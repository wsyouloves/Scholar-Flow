import { 
  getPersonalizedRecommendRequest, 
  getJournalsPersonalizedRequest,
  getMeetingsListRequest,
  getJournalsListRequest
} from '../../api/main'

Page({
  data: {
    recommendations: [],
    statusBarHeight: 20,
    loading: true,
    allMeetings: [],
    allJournals: []
  },

  onLoad() {
    const systemInfo = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: systemInfo.statusBarHeight });
    this.loadRecommendations();
  },

  onShow() {
    // 不再重复加载，只在 onLoad 时加载一次
  },

  async loadRecommendations() {
    this.setData({ loading: true });
    
    // 优先从缓存读取
    const cachedMeetingRec = wx.getStorageSync('meetingRecommendations')
    const cachedJournalRec = wx.getStorageSync('journalRecommendations')
    const cachedAllMeetings = wx.getStorageSync('allMeetings')
    const cachedAllJournals = wx.getStorageSync('allJournals')
    
    if (cachedMeetingRec && cachedJournalRec && wx.getStorageSync('recommendDataLoaded')) {
      // 使用缓存数据
      const allMeetings = (cachedAllMeetings || []).map(meeting => {
        const ddlDate = new Date(meeting.ddlTimestamp);
        const ddlStr = `${ddlDate.getFullYear()}-${String(ddlDate.getMonth() + 1).padStart(2, '0')}-${String(ddlDate.getDate()).padStart(2, '0')} ${String(ddlDate.getHours()).padStart(2, '0')}:${String(ddlDate.getMinutes()).padStart(2, '0')}`;
        return {
          ...meeting,
          ddl: ddlStr,
          type: 'conference'
        };
      });

      const allJournals = (cachedAllJournals || []).map(journal => {
        const defaultDdl = new Date();
        defaultDdl.setDate(defaultDdl.getDate() + 30);
        return {
          ...journal,
          ddl: journal.ddlNote || '滚动出版',
          ddlTimestamp: journal.ddlTimestamp || defaultDdl.getTime(),
          type: 'journal'
        };
      });

      const meetingRecs = (cachedMeetingRec || []).map(rec => {
        const full = allMeetings.find(m => m.id === rec.id);
        return full ? { ...full, item_id: rec.id, item_type: 'meeting', reason: rec.reason || '根据你的研究方向推荐' } : {
          ...rec,
          item_id: rec.id,
          item_type: 'meeting',
          type: 'conference',
          reason: rec.reason || '根据你的研究方向推荐'
        };
      });

      const journalRecs = (cachedJournalRec || []).map(rec => {
        const full = allJournals.find(j => j.id === rec.id);
        return full ? { ...full, item_id: rec.id, item_type: 'journal', reason: rec.reason || '根据你的研究方向推荐' } : {
          ...rec,
          item_id: rec.id,
          item_type: 'journal',
          type: 'journal',
          reason: rec.reason || '根据你的研究方向推荐'
        };
      });

      const recommendations = [...meetingRecs, ...journalRecs];
      this.setData({ recommendations, loading: false, allMeetings, allJournals });
      return;
    }
    
    // 无缓存时重新请求
    try {
      const [meetingRes, journalRes, allMeetingsRes, allJournalsRes] = await Promise.all([
        getPersonalizedRecommendRequest().catch(() => ({ data: [] })),
        getJournalsPersonalizedRequest().catch(() => ({ data: [] })),
        getMeetingsListRequest().catch(() => ({ data: [] })),
        getJournalsListRequest().catch(() => ({ data: [] }))
      ]);

      const allMeetings = (allMeetingsRes.data || []).map(meeting => {
        const ddlDate = new Date(meeting.ddlTimestamp);
        const ddlStr = `${ddlDate.getFullYear()}-${String(ddlDate.getMonth() + 1).padStart(2, '0')}-${String(ddlDate.getDate()).padStart(2, '0')} ${String(ddlDate.getHours()).padStart(2, '0')}:${String(ddlDate.getMinutes()).padStart(2, '0')}`;
        return {
          ...meeting,
          ddl: ddlStr,
          type: 'conference'
        };
      });

      const allJournals = (allJournalsRes.data || []).map(journal => {
        const defaultDdl = new Date();
        defaultDdl.setDate(defaultDdl.getDate() + 30);
        return {
          ...journal,
          ddl: journal.ddlNote || '滚动出版',
          ddlTimestamp: journal.ddlTimestamp || defaultDdl.getTime(),
          type: 'journal'
        };
      });

      const meetingRecs = (meetingRes.data || []).map(rec => {
        const full = allMeetings.find(m => m.id === rec.id);
        return full ? { ...full, item_id: rec.id, item_type: 'meeting', reason: rec.reason || '根据你的研究方向推荐' } : {
          ...rec,
          item_id: rec.id,
          item_type: 'meeting',
          type: 'conference',
          reason: rec.reason || '根据你的研究方向推荐'
        };
      });

      const journalRecs = (journalRes.data || []).map(rec => {
        const full = allJournals.find(j => j.id === rec.id);
        return full ? { ...full, item_id: rec.id, item_type: 'journal', reason: rec.reason || '根据你的研究方向推荐' } : {
          ...rec,
          item_id: rec.id,
          item_type: 'journal',
          type: 'journal',
          reason: rec.reason || '根据你的研究方向推荐'
        };
      });

      const recommendations = [...meetingRecs, ...journalRecs];
      this.setData({ recommendations, loading: false });
    } catch (e) {
      console.error('获取推荐失败', e);
      this.setData({ recommendations: [], loading: false });
    }
  },

  onItemTap(e) {
    const item = e.currentTarget.dataset.item;
    if (item.item_type === 'meeting') {
      const fullItem = {
        ...item,
        id: item.item_id,
        type: 'conference',
        ccfLevelCode: (item.ccfLevel || '').slice(-1),
        isRecommended: true
      };
      wx.navigateTo({
        url: `/pages/meetings-detail/index?item=${encodeURIComponent(JSON.stringify(fullItem))}`
      });
    } else if (item.item_type === 'journal') {
      const fullItem = {
        ...item,
        id: item.item_id,
        type: 'journal',
        ccfLevelCode: (item.ccfLevel || '').slice(-1),
        isRecommended: true
      };
      wx.navigateTo({
        url: `/pages/journals-detail/index?item=${encodeURIComponent(JSON.stringify(fullItem))}`
      });
    }
  },

  goBack() {
    wx.navigateBack();
  }
});