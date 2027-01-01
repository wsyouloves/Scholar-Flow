import { getFavoritesRequest, addFavoriteRequest, removeFavoriteRequest, getLatexTemplateRequest, getWordTemplateRequest } from '../../api/main'

Page({
  data: {
    item: null,
    isCollected: false,
    type: '',
    statusBarHeight: 20,
    isRecommended: false,
    favRecordId: null
  },

  onLoad(options) {
    const systemInfo = wx.getSystemInfoSync();
    this.setData({ statusBarHeight: systemInfo.statusBarHeight });

    const item = JSON.parse(decodeURIComponent(options.item));
    const type = item.type || 'conference';
    this.setData({ item, type, isRecommended: item.isRecommended || false });
    this.checkCollectStatus();
  },

  async checkCollectStatus() {
    try {
      const res = await getFavoritesRequest();
      const favorites = res.data || [];
      const { item, type } = this.data;
      if (!item) return;
      const favType = type === 'conference' ? 'meeting' : 'journal';
      const match = favorites.find(f => f.item_type === favType && f.item_id === item.id);
      if (match) {
        this.setData({ isCollected: true, favRecordId: match.id });
      } else {
        this.setData({ isCollected: false, favRecordId: null });
      }
    } catch (e) {
      // Fallback to local storage
      const stored = wx.getStorageSync('collectedItems') || [];
      const { item, type } = this.data;
      if (!item) return;
      const isCollected = stored.some(col => col.id === item.id && col.type === type);
      this.setData({ isCollected });
    }
  },

  goBack() {
    wx.navigateBack();
  },

  async toggleCollect() {
    const { item, type, isCollected, favRecordId } = this.data;
    if (!item) return;

    if (!isCollected) {
      try {
        const itemType = type === 'conference' ? 'meeting' : 'journal';
        const res = await addFavoriteRequest({ item_type: itemType, item_id: item.id });
        this.setData({ isCollected: true, favRecordId: res.data.id });
        wx.showToast({ title: '收藏成功', icon: 'success', duration: 1000 });
      } catch (e) {
        wx.showToast({ title: '收藏失败', icon: 'none' });
      }
    } else {
      if (favRecordId) {
        try {
          await removeFavoriteRequest(favRecordId);
        } catch (e) {}
      }
      this.setData({ isCollected: false, favRecordId: null });
      wx.showToast({ title: '取消收藏', icon: 'none', duration: 1000 });
    }
  },

  copyOfficialUrl() {
    const url = this.data.item.officialUrl;
    if (url && url !== '') {
      wx.setClipboardData({
        data: url,
        success: () => wx.showToast({ title: '链接已复制', icon: 'success' })
      });
    } else {
      wx.showToast({ title: '暂无官网链接', icon: 'none' });
    }
  },

  getLatexTemplate() {
    const { item } = this.data;
    if (!item) {
      wx.showToast({ title: '暂无数据', icon: 'none' });
      return;
    }

    wx.showActionSheet({
      itemList: ['LaTeX 模板', 'Word 模板'],
      success: async (res) => {
        const templateType = res.tapIndex === 0 ? 'latex' : 'word';
        const itemType = 'meeting';
        // 使用 .txt 格式以确保兼容性
        const fileExt = 'txt';
        const fileLabel = templateType === 'latex' ? 'LaTeX' : 'Word';
        
        console.log(`[模板下载] 开始下载: ${templateType}, itemType: ${itemType}, itemId: ${item.id}`);
        
        wx.showLoading({ title: '正在下载...', mask: true });
        
        try {
          // 获取模板数据
          console.log(`[模板下载] 发起请求: /templates/${templateType}/${itemType}/${item.id}`);
          const templateRes = templateType === 'latex' 
            ? await getLatexTemplateRequest(itemType, item.id)
            : await getWordTemplateRequest(itemType, item.id);
          console.log(`[模板下载] 请求成功, 数据类型: ${typeof templateRes}, 长度: ${templateRes instanceof ArrayBuffer ? templateRes.byteLength : (templateRes?.length || 0)}`);

          // 将 ArrayBuffer 转换为字符串
          let templateContent = '';
          if (templateRes instanceof ArrayBuffer) {
            console.log(`[模板下载] 转换 ArrayBuffer 为字符串`);
            templateContent = String.fromCharCode(...new Uint8Array(templateRes));
          } else if (typeof templateRes === 'string') {
            console.log(`[模板下载] 直接使用字符串数据`);
            templateContent = templateRes;
          } else {
            throw new Error(`无法解析模板数据: ${typeof templateRes}`);
          }
          console.log(`[模板下载] 模板内容长度: ${templateContent.length} 字符`);

          // 生成文件名（移除特殊字符）
          const safeTitle = (item.title || 'template').replace(/[\\/:*?"<>|]/g, '_');
          const fileName = `${safeTitle}_${fileLabel}.${fileExt}`;
          const tempFilePath = `${wx.env.USER_DATA_PATH}/${fileName}`;
          console.log(`[模板下载] 目标文件路径: ${tempFilePath}`);
          
          // 写入临时文件
          console.log(`[模板下载] 开始写入文件`);
          await new Promise((resolve, reject) => {
            wx.getFileSystemManager().writeFile({
              filePath: tempFilePath,
              data: templateContent,
              encoding: 'utf8',
              success: () => {
                console.log(`[模板下载] 文件写入成功`);
                resolve();
              },
              fail: (err) => {
                console.error(`[模板下载] 文件写入失败:`, err);
                reject(new Error(`写入文件失败: ${err.errMsg}`));
              }
            });
          });

          wx.hideLoading();
          
          // 尝试打开文件（txt格式兼容性更好）
          console.log(`[模板下载] 准备打开文件`);
          await new Promise((resolve) => {
            wx.openDocument({
              filePath: tempFilePath,
              showMenu: true,
              success: () => {
                console.log(`[模板下载] 文件打开成功`);
                wx.showToast({ title: '打开成功', icon: 'success', duration: 2000 });
                resolve();
              },
              fail: (err) => {
                console.error(`[模板下载] 文件打开失败:`, err);
                // 如果无法打开，提供复制选项
                wx.showModal({
                  title: '文件已保存',
                  content: `${fileLabel}模板已保存到本地，您可以用其他应用打开。是否复制模板内容到剪贴板？`,
                  confirmText: '复制',
                  cancelText: '知道了',
                  success: (modalRes) => {
                    if (modalRes.confirm) {
                      wx.setClipboardData({
                        data: templateContent,
                        success: () => {
                          wx.showToast({ title: '已复制到剪贴板', icon: 'success', duration: 2000 });
                        }
                      });
                    }
                  }
                });
                resolve();
              }
            });
          });
        } catch (e) {
          wx.hideLoading();
          console.error('[模板下载] 下载失败:', e);
          wx.showToast({ title: `下载失败: ${e.message || '未知错误'}`, icon: 'none', duration: 2000 });
        }
      },
      fail: (err) => {
        console.log(`[模板下载] 用户取消选择:`, err);
      }
    });
  }
});
