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
    // 1. 下载图片转换为 Base64
    const fileRes = await cloud.downloadFile({ fileID });
    const imageBase64 = fileRes.fileContent.toString('base64');

    // 2. 检查凭据并调用腾讯云高精度 OCR
    if (!process.env.SECRETID || !process.env.SECRETKEY) {
      throw new Error("请在云函数环境变量中配置 SECRETID 和 SECRETKEY");
    }
    const tencentcloud = require("tencentcloud-sdk-nodejs-ocr");
    const OcrClient = tencentcloud.ocr.v20181119.Client;
    const ocrClient = new OcrClient({
      credential: {
        secretId: process.env.SECRETID,
        secretKey: process.env.SECRETKEY,
      },
      region: "ap-guangzhou",
      profile: { httpProfile: { endpoint: "ocr.tencentcloudapi.com" } }
    });

    const ocrResult = await ocrClient.GeneralAccurateOCR({ ImageBase64: imageBase64 });
    const textDetections = ocrResult.TextDetections || [];

    if (textDetections.length === 0) {
      return { success: true, items: [], fullText: '' };
    }

    // 3. 组合文本并返给主程序，将 AI 拆分到小程序端
    const fullText = textDetections.map(i => i.DetectedText).join('\n');
    const items = textDetections.map(i => ({ text: i.DetectedText, ...i }));

    return {
      success: true,
      items: items,
      fullText: fullText
    };
  } catch (err) {
    console.error('OCR 提取失败：', err);
    return {
      success: false,
      error: err.message || '识别失败',
    };
  }
};
