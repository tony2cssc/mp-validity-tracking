/**
 * format.js — 日期计算、格式化与 OCR 文本解析工具集
 */

/**
 * 将 Date 对象格式化为 YYYY-MM-DD 字符串
 */
function formatDate(date) {
  if (!date) return '';
  if (typeof date === 'string') return date;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 计算距离指定日期的剩余天数（正数表示未过期，负数已过期）
 */
function getDaysRemaining(expiryDateStr) {
  if (!expiryDateStr) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 增加防御：如果是字符串则处理 iOS 兼容性，否则直接尝试转换
  const dateInput = typeof expiryDateStr === 'string' ? expiryDateStr.replace(/-/g, '/') : expiryDateStr;
  const expiry = new Date(dateInput);

  if (isNaN(expiry.getTime())) return 0; // 无效日期保护

  expiry.setHours(0, 0, 0, 0);
  const diff = expiry.getTime() - today.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}


/**
 * 根据剩余天数和类别判断物品状态
 * @returns {'expired'|'warning'|'normal'}
 */
function getItemStatus(daysRemaining, category) {
  if (daysRemaining < 0) return 'expired';
  const app = getApp();
  const warningDays = (app && app.globalData && app.globalData.warningDays) || {};
  const threshold = warningDays[category] || 7;
  if (daysRemaining <= threshold) return 'warning';
  return 'normal';
}

/**
 * 获取今天的日期字符串
 */
function getToday() {
  return formatDate(new Date());
}

/**
 * 根据生产日期和保质期（月）计算有效期
 */
function calcExpiryDate(productionDateStr, shelfLifeMonths) {
  if (!productionDateStr || !shelfLifeMonths) return '';
  const date = new Date(productionDateStr.replace(/-/g, '/'));
  date.setMonth(date.getMonth() + parseInt(shelfLifeMonths));
  return formatDate(date);
}

/**
 * 从 OCR 文本中解析产品信息
 * 返回 { name, category, manufacturer, productionDate, expiryDate, shelfLife, hint }
 */
function parseOCRText(textItems) {
  if (!textItems || !Array.isArray(textItems) || textItems.length === 0) {
    return {};
  }

  const fullText = textItems.map(item => item.text || item).join('\n');
  const result = {};

  // 1. 提取有效期 / 失效日期
  const expiryPatterns = [
    /(?:有效期[至到]|EXP(?:IRY)?\.?\s*(?:DATE)?[:\s]?|失效日期[:\s]?|使用期限[至到])\s*[:：]?\s*(\d{4}[\s./\-年]\d{1,2}[\s./\-月]\d{1,2}[日号]?)/i,
    /(?:有效期[至到]|EXP)\s*[:：]?\s*(\d{4}\d{2}\d{2})/i,
  ];
  for (const pattern of expiryPatterns) {
    const match = fullText.match(pattern);
    if (match) {
      result.expiryDate = normalizeDate(match[1]);
      break;
    }
  }

  // 2. 提取生产日期
  const prodPatterns = [
    /(?:生产日期|制造日期|产品日期|MFG\.?\s*(?:DATE)?)[:\s：]*(\d{4}[\s./\-年]\d{1,2}[\s./\-月]\d{1,2}[日号]?)/i,
    /(?:生产日期|制造日期)[:\s：]*(\d{4}\d{2}\d{2})/i,
  ];
  for (const pattern of prodPatterns) {
    const match = fullText.match(pattern);
    if (match) {
      result.productionDate = normalizeDate(match[1]);
      break;
    }
  }

  // 3. 提取保质期
  const shelfPatterns = [
    /保质期[:\s：]*(\d+)\s*个?月/i,
    /保质期[:\s：]*(\d+)\s*天/i,
    /保质期[:\s：]*(\d+)\s*年/i,
  ];
  for (const pattern of shelfPatterns) {
    const match = fullText.match(pattern);
    if (match) {
      const value = parseInt(match[0].match(/\d+/)[0]);
      if (pattern.source.includes('年')) {
        result.shelfLife = value * 12;
      } else if (pattern.source.includes('天')) {
        result.shelfLife = Math.round(value / 30);
        result.shelfLifeDays = value;
      } else {
        result.shelfLife = value;
      }
      break;
    }
  }

  // 4. 如果有生产日期和保质期但没有有效期，则计算
  if (result.productionDate && result.shelfLife && !result.expiryDate) {
    result.expiryDate = calcExpiryDate(result.productionDate, result.shelfLife);
  }

  // 5. 提取生产厂家
  const mfgPatterns = [
    /(?:生产(?:企业|商|厂家|者)|制造商|出品|企业名称|公司名称)[:\s：]*(.+)/,
    /(?:委托(?:方|企业))[:\s：]*(.+)/,
  ];
  for (const pattern of mfgPatterns) {
    const match = fullText.match(pattern);
    if (match) {
      result.manufacturer = match[1].trim().substring(0, 50);
      break;
    }
  }

  // 6. 提取品名 / 产品名称
  const namePatterns = [
    /(?:品\s*名|产品名称|商品名称|名\s*称|通用名称|品牌名称)[:\s：]*(.+)/,
  ];
  for (const pattern of namePatterns) {
    const match = fullText.match(pattern);
    if (match) {
      result.name = match[1].trim().substring(0, 30);
      break;
    }
  }

  // 7. 推测类别
  const categoryKeywords = {
    '药品': ['药', '胶囊', '片剂', '口服液', '国药准字', '批准文号', 'OTC', '处方'],
    '保健品': ['保健', '维生素', '钙片', '营养', '膳食补充'],
    '食品': ['食品', '饮料', '配料表', '营养成分', '食用', '饮用', '牛奶', '酸奶'],
    '化妆品': ['化妆', '护肤', '面膜', '精华', '乳液', '防晒', '卸妆'],
  };
  for (const [cat, keywords] of Object.entries(categoryKeywords)) {
    if (keywords.some(kw => fullText.includes(kw))) {
      result.category = cat;
      break;
    }
  }

  // 8. 检查是否有提示性文字（如"日期见瓶身"），意味着需要重新拍摄
  const hintPatterns = [
    /(?:生产日期|有效期|保质期).*(?:见|详见)\s*(?:瓶身|瓶盖|包装|封口|喷码|标签|罐底|盒底|袋身|外包装)/,
    /(?:见|详见)\s*(?:瓶身|瓶盖|包装|封口|喷码|标签|罐底|盒底|袋身|外包装).*(?:日期|有效期)/,
  ];
  for (const pattern of hintPatterns) {
    if (pattern.test(fullText)) {
      result.hint = '检测到"日期见包装"提示，请拍摄包含具体日期的位置';
      break;
    }
  }

  return result;
}

/**
 * 将各种日期格式归一化为 YYYY-MM-DD
 */
function normalizeDate(raw) {
  if (!raw) return '';
  // 移除空格
  let s = raw.replace(/\s+/g, '');
  // 替换中文符号
  s = s.replace(/年/g, '-').replace(/月/g, '-').replace(/[日号]/g, '');
  // 替换 . 和 /
  s = s.replace(/[./]/g, '-');
  // 处理纯数字 (20231231)
  if (/^\d{8}$/.test(s)) {
    s = s.substring(0, 4) + '-' + s.substring(4, 6) + '-' + s.substring(6, 8);
  }
  // 补零
  const parts = s.split('-');
  if (parts.length === 3) {
    return parts[0] + '-' + parts[1].padStart(2, '0') + '-' + parts[2].padStart(2, '0');
  }
  return s;
}

module.exports = {
  formatDate,
  getDaysRemaining,
  getItemStatus,
  getToday,
  calcExpiryDate,
  parseOCRText,
  normalizeDate,
};
