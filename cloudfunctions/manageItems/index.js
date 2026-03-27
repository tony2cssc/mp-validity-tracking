// 云函数入口文件：manageItems
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const itemsCollection = db.collection('items');

exports.main = async (event, context) => {
  const { action, data, itemId } = event;
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  switch (action) {
    // 新增物品
    case 'add':
      return handleAdd(openid, data);
    // 查询物品列表
    case 'get':
      return handleGet(openid, data);
    // 更新物品
    case 'update':
      return handleUpdate(openid, itemId, data);
    // 删除物品
    case 'delete':
      return handleDelete(openid, itemId);
    default:
      return { success: false, error: `未知操作：${action}` };
  }
};

async function handleAdd(openid, data) {
  try {
    const now = new Date();
    const result = await itemsCollection.add({
      data: {
        _openid: openid,
        name: data.name || '',
        category: data.category || '其他',
        manufacturer: data.manufacturer || '',
        productionDate: data.productionDate || '',
        expiryDate: data.expiryDate || '',
        shelfLife: data.shelfLife || '',
        createdAt: now,
        updatedAt: now,
      },
    });
    return { success: true, _id: result._id };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function handleGet(openid, data) {
  try {
    const query = { _openid: openid };

    // 支持按类别过滤（可选）
    if (data && data.category && data.category !== '全部') {
      query.category = data.category;
    }

    const countResult = await itemsCollection.where(query).count();
    const total = countResult.total;

    // 分页获取全部数据（每次最多100条）
    const batchSize = 100;
    const tasks = [];
    for (let i = 0; i < total; i += batchSize) {
      tasks.push(
        itemsCollection
          .where(query)
          .orderBy('expiryDate', 'asc')
          .skip(i)
          .limit(batchSize)
          .get()
      );
    }

    const results = await Promise.all(tasks);
    let items = [];
    results.forEach(r => {
      items = items.concat(r.data);
    });

    return { success: true, data: items, total };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function handleUpdate(openid, itemId, data) {
  try {
    const result = await itemsCollection.doc(itemId).update({
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
    return { success: true, updated: result.stats.updated };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

async function handleDelete(openid, itemId) {
  try {
    const result = await itemsCollection.doc(itemId).remove();
    return { success: true, removed: result.stats.removed };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
