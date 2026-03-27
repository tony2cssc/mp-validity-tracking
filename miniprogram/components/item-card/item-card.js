const { getDaysRemaining, getItemStatus } = require('../../utils/format');

Component({
  properties: {
    item: { type: Object, value: {} },
  },

  data: {
    daysRemaining: 0,
    status: 'normal',
    daysText: '',
  },

  observers: {
    'item': function (item) {
      if (!item || !item.expiryDate) return;
      const daysRemaining = getDaysRemaining(item.expiryDate);
      const status = getItemStatus(daysRemaining, item.category);

      let daysText = '';
      if (daysRemaining < 0) {
        daysText = `已过期${Math.abs(daysRemaining)}天`;
      } else if (daysRemaining === 0) {
        daysText = '今天到期';
      } else {
        daysText = `剩余${daysRemaining}天`;
      }

      this.setData({ daysRemaining, status, daysText });
    },
  },

  methods: {
    onTap() {
      this.triggerEvent('tap', { item: this.data.item });
    },
  },
});
