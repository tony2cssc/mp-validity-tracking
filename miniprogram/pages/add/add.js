const { parseOCRText, calcExpiryDate, getToday } = require('../../utils/format');

Page({
  data: {
    // 表单数据
    name: '',
    category: '食品',
    categoryIndex: 0,
    manufacturer: '',
    productionDate: '',
    shelfLife: '',
    expiryDate: '',

    // 状态
    isEdit: false,
    itemId: '',
    loading: false,
    recognizing: false,
    imageUrl: '',

    // 选项
    categories: [],
    today: '',
  },

  onLoad(options) {
    const app = getApp();
    const categories = app.globalData.categories || ['食品', '药品', '保健品', '化妆品', '日用品', '其他'];
    this.setData({
      categories,
      today: getToday(),
    });

    // 编辑模式
    if (options.id) {
      this.setData({ isEdit: true, itemId: options.id });
      wx.setNavigationBarTitle({ title: '编辑物品' });
      this.loadItem(options.id);
    }
  },

  async loadItem(id) {
    try {
      this.setData({ loading: true });
      const res = await wx.cloud.callFunction({
        name: 'manageItems',
        data: { action: 'get', data: {} },
      });

      if (res.result && res.result.success) {
        const item = res.result.data.find(i => i._id === id);
        if (item) {
          const categoryIndex = this.data.categories.indexOf(item.category);
          this.setData({
            name: item.name || '',
            category: item.category || '食品',
            categoryIndex: categoryIndex >= 0 ? categoryIndex : 0,
            manufacturer: item.manufacturer || '',
            productionDate: item.productionDate || '',
            shelfLife: item.shelfLife || '',
            expiryDate: item.expiryDate || '',
          });
        }
      }
    } catch (err) {
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  // 选择图片（拍照或相册）
  onChooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      camera: 'back',
      success: (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath;
        this.setData({ imageUrl: tempFilePath });
        this.doOCR(tempFilePath);
      },
    });
  },

  // 执行 OCR 识别
  async doOCR(filePath) {
    this.setData({ recognizing: true });
    wx.showLoading({ title: '正在识别...' });

    try {
      // 先上传到云存储获取 fileID
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath: `ocr/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`,
        filePath: filePath,
      });

      // 调用 OCR 云函数
      const ocrRes = await wx.cloud.callFunction({
        name: 'ocrRecognize',
        data: { fileID: uploadRes.fileID },
      });

      if (ocrRes.result && ocrRes.result.success && ocrRes.result.items) {
        const parsed = parseOCRText(ocrRes.result.items);
        this.applyOCRResult(parsed);
      } else {
        wx.showToast({ title: '未能识别文字，请手动输入', icon: 'none', duration: 2000 });
      }
    } catch (err) {
      console.error('OCR 识别出错：', err);
      wx.showToast({ title: '识别失败，请手动输入', icon: 'none', duration: 2000 });
    } finally {
      wx.hideLoading();
      this.setData({ recognizing: false });
    }
  },

  // 应用 OCR 解析结果
  applyOCRResult(parsed) {
    // 检查是否有"日期见包装"提示
    if (parsed.hint) {
      wx.showModal({
        title: '提示',
        content: parsed.hint,
        confirmText: '重新拍摄',
        cancelText: '手动填写',
        success: (res) => {
          if (res.confirm) {
            this.onChooseImage();
          }
        },
      });
    }

    const updates = {};
    if (parsed.name) updates.name = parsed.name;
    if (parsed.manufacturer) updates.manufacturer = parsed.manufacturer;
    if (parsed.productionDate) updates.productionDate = parsed.productionDate;
    if (parsed.expiryDate) updates.expiryDate = parsed.expiryDate;
    if (parsed.shelfLife) updates.shelfLife = String(parsed.shelfLife);
    if (parsed.category) {
      updates.category = parsed.category;
      const idx = this.data.categories.indexOf(parsed.category);
      if (idx >= 0) updates.categoryIndex = idx;
    }

    if (Object.keys(updates).length > 0) {
      this.setData(updates);
      wx.showToast({ title: '识别完成', icon: 'success', duration: 1500 });
    }
  },

  // 表单输入事件
  onNameInput(e) {
    this.setData({ name: e.detail.value });
  },

  onCategoryChange(e) {
    const idx = parseInt(e.detail.value);
    this.setData({
      categoryIndex: idx,
      category: this.data.categories[idx],
    });
  },

  onManufacturerInput(e) {
    this.setData({ manufacturer: e.detail.value });
  },

  onProductionDateChange(e) {
    const productionDate = e.detail.value;
    this.setData({ productionDate });
    // 自动计算有效期
    if (this.data.shelfLife) {
      const expiryDate = calcExpiryDate(productionDate, this.data.shelfLife);
      if (expiryDate) this.setData({ expiryDate });
    }
  },

  onShelfLifeInput(e) {
    const shelfLife = e.detail.value;
    this.setData({ shelfLife });
    // 自动计算有效期
    if (this.data.productionDate && shelfLife) {
      const expiryDate = calcExpiryDate(this.data.productionDate, shelfLife);
      if (expiryDate) this.setData({ expiryDate });
    }
  },

  onExpiryDateChange(e) {
    this.setData({ expiryDate: e.detail.value });
  },

  // 提交表单
  async onSubmit() {
    const { name, category, manufacturer, productionDate, shelfLife, expiryDate, isEdit, itemId } = this.data;

    // 校验
    if (!name.trim()) {
      return wx.showToast({ title: '请输入物品名称', icon: 'none' });
    }
    if (!expiryDate) {
      return wx.showToast({ title: '请选择有效期', icon: 'none' });
    }

    this.setData({ loading: true });
    wx.showLoading({ title: '保存中...' });

    try {
      const itemData = {
        name: name.trim(),
        category,
        manufacturer: manufacturer.trim(),
        productionDate,
        shelfLife,
        expiryDate,
      };

      const action = isEdit ? 'update' : 'add';
      const params = {
        action,
        data: itemData,
      };
      if (isEdit) params.itemId = itemId;

      const res = await wx.cloud.callFunction({
        name: 'manageItems',
        data: params,
      });

      if (res.result && res.result.success) {
        wx.showToast({ title: isEdit ? '更新成功' : '添加成功', icon: 'success' });
        setTimeout(() => {
          if (isEdit) {
            wx.navigateBack();
          } else {
            // 清空表单
            this.setData({
              name: '', manufacturer: '', productionDate: '',
              shelfLife: '', expiryDate: '', imageUrl: '',
              categoryIndex: 0, category: this.data.categories[0],
            });
          }
        }, 1500);
      } else {
        wx.showToast({ title: '保存失败', icon: 'none' });
      }
    } catch (err) {
      console.error('保存失败：', err);
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      wx.hideLoading();
      this.setData({ loading: false });
    }
  },
});
