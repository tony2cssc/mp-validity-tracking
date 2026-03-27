const { getDaysRemaining, getItemStatus } = require('../../utils/format');

Page({
  data: {
    loading: true,
    items: [],
    filteredItems: [],
    tabs: ['全部', '即将过期', '已过期'],
    activeTab: 0,
    searchKeyword: '',
  },

  onLoad() {
    this.loadData();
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
        const items = (res.result.data || []).map(item => {
          const daysRemaining = getDaysRemaining(item.expiryDate);
          const status = getItemStatus(daysRemaining, item.category);
          return { ...item, daysRemaining, status };
        });
        this.setData({ items });
        this.applyFilter();
      }
    } catch (err) {
      console.error('加载失败：', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onTabChange(e) {
    const activeTab = e.currentTarget.dataset.index;
    this.setData({ activeTab });
    this.applyFilter();
  },

  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value });
    this.applyFilter();
  },

  applyFilter() {
    const { items, activeTab, searchKeyword } = this.data;
    let filtered = [...items];

    // Tab 过滤
    if (activeTab === 1) {
      filtered = filtered.filter(i => i.status === 'warning');
    } else if (activeTab === 2) {
      filtered = filtered.filter(i => i.status === 'expired');
    }

    // 搜索过滤
    if (searchKeyword.trim()) {
      const kw = searchKeyword.trim().toLowerCase();
      filtered = filtered.filter(
        i =>
          (i.name && i.name.toLowerCase().includes(kw)) ||
          (i.manufacturer && i.manufacturer.toLowerCase().includes(kw)) ||
          (i.category && i.category.toLowerCase().includes(kw))
      );
    }

    this.setData({ filteredItems: filtered });
  },

  onItemTap(e) {
    const { item } = e.detail;
    wx.navigateTo({ url: `/pages/detail/detail?id=${item._id}` });
  },
});
