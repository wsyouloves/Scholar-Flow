import { getFavoritesRequest, removeFavoriteRequest } from '../../api/main'

Page({
  data: {
    favorites: [],
    statusBarHeight: 20,
    loading: true
  },

  onLoad() {
    const systemInfo = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: systemInfo.statusBarHeight });
  },

  onShow() {
    this.loadFavorites();
  },

  async loadFavorites() {
    this.setData({ loading: true });
    try {
      const res = await getFavoritesRequest();
      const favorites = (res.data || []).map(f => ({
        favRecordId: f.id,  // 收藏记录ID，用于删除操作
        item_id: f.item_id,
        item_type: f.item_type,
        title: f.title,
        ccfLevel: f.ccfLevel,
        category: f.category,
        description: f.description || '',
        introduction: f.introduction || '',
        officialUrl: f.officialUrl || '',
        location: f.location || '',
        deadlineNote: f.deadlineNote || '',
        ddlTimestamp: f.ddlTimestamp,
        publisher: f.publisher || '',
        impactFactor: f.impactFactor || '',
        shortTitle: f.shortTitle || '',
        created_at: f.created_at
      }));
      this.setData({ favorites, loading: false });
    } catch (e) {
      console.error('加载收藏失败:', e);
      this.setData({ favorites: [], loading: false });
    }
  },

  async onRemoveFavorite(e) {
    const { favrecordid } = e.currentTarget.dataset;
    if (!favrecordid) {
      wx.showToast({ title: '收藏记录ID无效', icon: 'none' });
      return;
    }
    try {
      await removeFavoriteRequest(favrecordid);
      wx.showToast({ title: '已取消收藏', icon: 'none' });
      this.loadFavorites();
    } catch (e) {
      wx.showToast({ title: '操作失败，请重试', icon: 'none' });
    }
  },

  onItemTap(e) {
    const item = e.currentTarget.dataset.item;
    if (item.item_type === 'meeting') {
      const fullItem = {
        ...item,
        id: item.item_id,
        type: 'conference',
        ccfLevelCode: (item.ccfLevel || '').slice(-1)
      };
      wx.navigateTo({
        url: `/pages/meetings-detail/index?item=${encodeURIComponent(JSON.stringify(fullItem))}`
      });
    } else if (item.item_type === 'journal') {
      const fullItem = {
        ...item,
        id: item.item_id,
        type: 'journal',
        ccfLevelCode: (item.ccfLevel || '').slice(-1)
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
