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

      if (ocrRes.result && ocrRes.result.success) {
        const fullText = ocrRes.result.fullText;
        const items = ocrRes.result.items;

        if (fullText) {
          wx.showLoading({ title: 'AI 分析中...' });
          try {
            const ai = wx.cloud.extend.AI;
            const model = ai.createModel("deepseek");

            const prompt = `你是一个智能助手，负责从以下OCR提取的文本中提取物品参数。
请以严格的 JSON 格式输出，不要包含 Markdown 标记包裹(不需要\`\`\`json)，只需输出一个JSON对象：
{
  "name": "产品名称（如有）",
  "manufacturer": "生产厂家（如有）",
  "productionDate": "生产日期（如有，格式YYYY-MM-DD）",
  "expiryDate": "有效期/失效日期/EXP（如有，格式YYYY-MM-DD）",
  "shelfLife": "保质期数字（如果是保质期N个月，直接填N，只输出纯数字）",
  "category": "必须从[食品, 药品, 保健品, 化妆品, 日用品, 其他]中选择最合适的",
  "hint": "如果文本中包含类似于'日期见包装'、'详见包装'等的提示语，请输出：'检测到\"日期见包装\"提示，请拍摄包含具体日期的位置'"
}
如果某个字段在文本中找不到对应的内容，则请不要输出该字段（或者值为null/空字符串）。

OCR 文本如下：
${fullText}
`;

            const res = await model.generateText({
              model: "deepseek-v3.2",
              messages: [{ role: "user", content: prompt }]
            });

            let text = res.choices[0].message.content.trim();
            if (text.startsWith('```json')) {
              text = text.replace(/^```json\n/, '').replace(/\n```$/, '');
            } else if (text.startsWith('```')) {
              text = text.replace(/^```\n/, '').replace(/\n```$/, '');
            }
            
            const parsed = JSON.parse(text);
            if (parsed.shelfLife) {
              parsed.shelfLife = String(parsed.shelfLife);
            }
            if (parsed && Object.keys(parsed).length > 0) {
              this.applyOCRResult(parsed);
            } else {
              throw new Error("AI 解析为空");
            }
          } catch (err) {
            console.error("AI 分析失败，降级回正则：", err);
            const parsedFallback = parseOCRText(items);
            if (parsedFallback && Object.keys(parsedFallback).length > 0) {
              this.applyOCRResult(parsedFallback);
            } else {
              wx.showToast({ title: '未能识别文字，请手动输入', icon: 'none', duration: 2000 });
            }
          }
        } else {
          wx.showToast({ title: '未能识别文字，请手动输入', icon: 'none', duration: 2000 });
        }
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
