const { getDaysRemaining, getItemStatus } = require('../../utils/format');

Page({
  data: {
    item: null,
    daysRemaining: 0,
    status: 'normal',
    daysText: '',
    loading: true,
    itemId: '',
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ itemId: options.id });
    }
  },

  onShow() {
    if (this.data.itemId) {
      this.loadItem(this.data.itemId);
    }
  },

  async loadItem(id) {
    this.setData({ loading: true });
    try {
      const res = await wx.cloud.callFunction({
        name: 'manageItems',
        data: { action: 'get', data: {} },
      });

      if (res.result && res.result.success) {
        const item = res.result.data.find(i => i._id === id);
        if (item) {
          const daysRemaining = getDaysRemaining(item.expiryDate);
          const status = getItemStatus(daysRemaining, item.category);

          let daysText = '';
          if (daysRemaining < 0) {
            daysText = `已过期 ${Math.abs(daysRemaining)} 天`;
          } else if (daysRemaining === 0) {
            daysText = '今天到期';
          } else {
            daysText = `剩余 ${daysRemaining} 天`;
          }

          this.setData({ item, daysRemaining, status, daysText });
        } else {
          wx.showToast({ title: '物品不存在', icon: 'none' });
        }
      }
    } catch (err) {
      console.error('加载详情失败：', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onEdit() {
    wx.navigateTo({ url: `/pages/add/add?id=${this.data.itemId}` });
  },

  onDelete() {
    wx.showModal({
      title: '确认删除',
      content: `确定要删除"${this.data.item.name}"吗？此操作不可恢复。`,
      confirmColor: '#FF4D4F',
      success: async (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '删除中...' });
          try {
            const result = await wx.cloud.callFunction({
              name: 'manageItems',
              data: { action: 'delete', itemId: this.data.itemId },
            });

            if (result.result && result.result.success) {
              wx.showToast({ title: '已删除', icon: 'success' });
              setTimeout(() => wx.navigateBack(), 1500);
            } else {
              wx.showToast({ title: '删除失败', icon: 'none' });
            }
          } catch (err) {
            wx.showToast({ title: '删除失败', icon: 'none' });
          } finally {
            wx.hideLoading();
          }
        }
      },
    });
  },
});
