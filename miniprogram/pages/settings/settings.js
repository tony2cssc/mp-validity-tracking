Page({
  data: {
    categories: [],
    warningDays: {},
  },

  onLoad() {
    const app = getApp();
    const categories = app.globalData.categories || [];
    const warningDays = { ...app.globalData.warningDays };
    this.setData({ categories, warningDays });
  },

  onDaysInput(e) {
    const category = e.currentTarget.dataset.category;
    const value = parseInt(e.detail.value) || 0;
    const warningDays = { ...this.data.warningDays };
    warningDays[category] = value;
    this.setData({ warningDays });
  },

  onSave() {
    const app = getApp();
    const { warningDays } = this.data;

    // 保存到 globalData
    app.globalData.warningDays = { ...warningDays };

    // 保存到本地存储
    wx.setStorageSync('warningDaysSettings', warningDays);

    wx.showToast({ title: '保存成功', icon: 'success' });
  },

  onClearCache() {
    wx.showModal({
      title: '确认',
      content: '确定要清除本地缓存吗？',
      success: (res) => {
        if (res.confirm) {
          wx.clearStorageSync();
          wx.showToast({ title: '已清除', icon: 'success' });
        }
      },
    });
  },
});
