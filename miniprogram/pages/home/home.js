const { getDaysRemaining, getItemStatus } = require('../../utils/format');

Page({
  data: {
    loading: true,
    stats: { expired: 0, warning: 0, normal: 0 },
    urgentItems: [],
  },

  onShow() {
    this.loadData();
  },

  async loadData() {
    this.setData({ loading: true });
    try {
      const res = await wx.cloud.callFunction({
        name: 'manageItems',
        data: { action: 'get', data: {} },
      });

      if (res.result && res.result.success) {
        const items = res.result.data || [];
        this.processItems(items);
      }
    } catch (err) {
      console.error('加载数据失败：', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  processItems(items) {
    const stats = { expired: 0, warning: 0, normal: 0 };
    const processed = items.map(item => {
      const daysRemaining = getDaysRemaining(item.expiryDate);
      const status = getItemStatus(daysRemaining, item.category);
      stats[status]++;
      return { ...item, daysRemaining, status };
    });

    // 紧急列表：先过期后临期，各按天数升序，最多5条
    const urgentItems = processed
      .filter(item => item.status === 'expired' || item.status === 'warning')
      .sort((a, b) => a.daysRemaining - b.daysRemaining)
      .slice(0, 5);

    this.setData({ stats, urgentItems });
  },

  onTapAdd() {
    wx.switchTab({ url: '/pages/add/add' });
  },

  onItemTap(e) {
    const { item } = e.detail;
    wx.navigateTo({ url: `/pages/detail/detail?id=${item._id}` });
  },

  onViewAll() {
    wx.navigateTo({ url: '/pages/list/list' });
  },
});
