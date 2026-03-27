// app.js
App({
  onLaunch: function () {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
      return;
    }

    wx.cloud.init({
      env: 'cloud1-9gr34cwk94c2b3c7',
      traceUser: true,
    });

    // 从本地存储读取用户自定义的预警天数设置
    const savedSettings = wx.getStorageSync('warningDaysSettings');
    if (savedSettings) {
      this.globalData.warningDays = Object.assign(
        this.globalData.warningDays,
        savedSettings
      );
    }
  },

  globalData: {
    env: 'cloud1-9gr34cwk94c2b3c7',
    // 分类预警天数：食品7天、药品90天、保健品90天、化妆品30天、日用品7天、其他7天
    warningDays: {
      '食品': 7,
      '药品': 90,
      '保健品': 90,
      '化妆品': 30,
      '日用品': 7,
      '其他': 7,
    },
    categories: ['食品', '药品', '保健品', '化妆品', '日用品', '其他'],
  },
});
