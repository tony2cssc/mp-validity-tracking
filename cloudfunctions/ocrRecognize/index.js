// 云函数入口文件：ocrRecognize
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

// 云函数入口函数
exports.main = async (event, context) => {
  const { fileID } = event;

  if (!fileID) {
    return { success: false, error: '缺少图片 fileID 参数' };
  }

  try {
    // 调用微信 OCR 印刷体文字识别
    const result = await cloud.openapi.ocr.printedText({
      type: 'photo',
      imgUrl: fileID,
    });

    return {
      success: true,
      items: result.items || [],
    };
  } catch (err) {
    console.error('OCR 识别失败：', err);
    // 如果 openapi 不可用，尝试备用方案
    return {
      success: false,
      error: err.message || 'OCR 识别失败',
    };
  }
};
