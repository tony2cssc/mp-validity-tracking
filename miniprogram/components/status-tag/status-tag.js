Component({
  properties: {
    days: { type: Number, value: 0 },
    category: { type: String, value: '其他' },
  },

  data: {
    statusText: '',
    statusClass: '',
  },

  observers: {
    'days, category': function (days) {
      let statusText = '';
      let statusClass = '';

      if (days < 0) {
        statusText = '已过期';
        statusClass = 'expired';
      } else if (days === 0) {
        statusText = '今天到期';
        statusClass = 'expired';
      } else {
        const app = getApp();
        const warningDays = app.globalData.warningDays || {};
        const threshold = warningDays[this.data.category] || 7;

        if (days <= threshold) {
          statusText = `${days}天后到期`;
          statusClass = 'warning';
        } else {
          statusText = '正常';
          statusClass = 'normal';
        }
      }

      this.setData({ statusText, statusClass });
    },
  },
});
