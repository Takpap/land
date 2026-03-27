const express = require('express');
const fs = require('fs/promises');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'consultations.json');
const ALLOWED_CHANNELS = new Set(['快手', '抖音', '其他']);

let writeQueue = Promise.resolve();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });

  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, '[]\n', 'utf-8');
  }
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

async function saveConsultation(record) {
  writeQueue = writeQueue.then(async () => {
    await ensureDataFile();

    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    let list;

    try {
      list = JSON.parse(raw);
      if (!Array.isArray(list)) {
        list = [];
      }
    } catch {
      list = [];
    }

    list.push(record);
    await fs.writeFile(DATA_FILE, `${JSON.stringify(list, null, 2)}\n`, 'utf-8');
  });

  return writeQueue;
}

app.post('/api/consultations', async (req, res) => {
  const channel = normalizeText(req.body.channel);
  const question = normalizeText(req.body.question);
  const phone = normalizeText(req.body.phone);
  const wechat = normalizeText(req.body.wechat);

  if (!ALLOWED_CHANNELS.has(channel)) {
    return res.status(400).json({ message: '渠道信息无效，请重新选择。' });
  }

  if (!question) {
    return res.status(400).json({ message: '请填写咨询问题。' });
  }

  if (!phone && !wechat) {
    return res.status(400).json({ message: '请至少留下电话或微信号。' });
  }

  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    channel,
    question,
    contact: {
      phone,
      wechat,
    },
  };

  try {
    await saveConsultation(record);
    return res.status(201).json({ message: '提交成功，我们会尽快联系您。' });
  } catch (error) {
    console.error('保存咨询信息失败：', error);
    return res.status(500).json({ message: '服务器繁忙，请稍后重试。' });
  }
});

app.use((req, res) => {
  res.status(404).json({ message: '未找到请求资源。' });
});

ensureDataFile()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`咨询页服务已启动：http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('初始化数据文件失败：', error);
    process.exit(1);
  });
