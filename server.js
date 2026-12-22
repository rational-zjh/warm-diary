// 日记软件 - 本地后端服务
// 使用 Node.js 内置模块，无需安装任何依赖
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const ENTRIES_DIR = path.join(DATA_DIR, 'entries');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

// 确保目录存在
fs.mkdirSync(ENTRIES_DIR, { recursive: true });

// ---------- 数据读写 ----------
const defaultConfig = {
  ai: {
    provider: 'openai',      // openai | deepseek | doubao（兼容 OpenAI 接口）
    apiKey: '',
    baseUrl: '',             // 留空则使用 provider 默认地址
    model: ''
  }
};

const providerDefaults = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  deepseek: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
  doubao: { baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: '' },
  custom: { baseUrl: '', model: '' } // 自定义：完全手动填写
};

function readConfig() {
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return { ...defaultConfig, ...cfg, ai: { ...defaultConfig.ai, ...(cfg.ai || {}) } };
  } catch (e) {
    return JSON.parse(JSON.stringify(defaultConfig));
  }
}

function writeConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function entryPath(date) {
  return path.join(ENTRIES_DIR, date + '.json');
}

function readEntry(date) {
  try {
    return JSON.parse(fs.readFileSync(entryPath(date), 'utf8'));
  } catch (e) {
    return null;
  }
}

// 返回某月有记录的日期列表，如 { '2026-08': ['2026-08-01', ...] }
function listMonthEntries(month) {
  const files = fs.readdirSync(ENTRIES_DIR);
  return files
    .filter((f) => f.startsWith(month) && f.endsWith('.json'))
    .map((f) => f.slice(0, 10));
}

// ---------- AI 翻译 ----------
async function translate(content, cfg) {
  const ai = cfg.ai;
  if (!ai.apiKey) {
    throw new Error('尚未配置 AI 翻译，请先点击右上角设置填入 API Key');
  }
  const def = providerDefaults[ai.provider] || providerDefaults.openai;
  const baseUrl = (ai.baseUrl || def.baseUrl).replace(/\/+$/, '');
  const model = ai.model || def.model;
  if (!baseUrl) {
    throw new Error('请填写接口地址（baseUrl），例如 https://api.example.com/v1');
  }
  if (!model) {
    throw new Error('当前服务商需要填写模型名称（model）');
  }

  const res = await fetch(baseUrl + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + ai.apiKey
    },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      messages: [
        {
          role: 'system',
          content: '你是一名专业的翻译助手。请把用户的中文日记内容翻译成自然、地道、简洁的英语表达，直接输出翻译结果，不要添加任何解释或引号。'
        },
        { role: 'user', content }
      ]
    })
  });

  if (!res.ok) {
    let detail = await res.text();
    try {
      const j = JSON.parse(detail);
      detail = (j.error && (j.error.message || j.error.code)) || detail;
    } catch (_) { /* 非 JSON，原样保留 */ }
    throw new Error('翻译请求失败（' + res.status + '）：' + String(detail).slice(0, 300));
  }
  const data = await res.json();
  const out = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!out) throw new Error('翻译服务返回了空结果');
  return out.trim();
}

// ---------- HTTP 工具 ----------
function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(new Error('请求体不是有效的 JSON')); }
    });
    req.on('error', reject);
  });
}

// ---------- 静态文件服务 ----------
function serveStatic(req, res, urlPath) {
  let filePath = path.join(PUBLIC_DIR, urlPath);
  if (urlPath === '/' || urlPath === '') filePath = path.join(PUBLIC_DIR, 'index.html');

  // 防止路径越界
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404); res.end('Not Found'); return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon'
    }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
}

// ---------- 路由 ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  const method = req.method;

  try {
    // 翻译
    if (p === '/api/translate' && method === 'POST') {
      const body = await readBody(req);
      if (!body.content || !body.content.trim()) {
        return sendJson(res, 400, { error: '内容为空' });
      }
      const cfg = readConfig();
      const translation = await translate(body.content.trim(), cfg);
      return sendJson(res, 200, { translation });
    }

    // 读取某月有记录的日期
    if (p === '/api/entries' && method === 'GET') {
      const month = url.searchParams.get('month');
      if (!/^\d{4}-\d{2}$/.test(month || '')) {
        return sendJson(res, 400, { error: 'month 格式应为 YYYY-MM' });
      }
      return sendJson(res, 200, { dates: listMonthEntries(month) });
    }

    // 读取某天记录
    if (p === '/api/entry' && method === 'GET') {
      const date = url.searchParams.get('date');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
        return sendJson(res, 400, { error: 'date 格式应为 YYYY-MM-DD' });
      }
      const entry = readEntry(date);
      return sendJson(res, 200, entry || { date, content: '', translation: '', updatedAt: null });
    }

    // 保存某天记录
    if (p === '/api/entry' && method === 'POST') {
      const body = await readBody(req);
      const date = body.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
        return sendJson(res, 400, { error: 'date 格式应为 YYYY-MM-DD' });
      }
      const entry = {
        date,
        content: String(body.content || '').trim(),
        translation: String(body.translation || '').trim(),
        updatedAt: new Date().toISOString()
      };
      fs.writeFileSync(entryPath(date), JSON.stringify(entry, null, 2), 'utf8');
      return sendJson(res, 200, entry);
    }

    // 删除某天记录
    if (p === '/api/entry' && method === 'DELETE') {
      const date = url.searchParams.get('date');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
        return sendJson(res, 400, { error: 'date 格式应为 YYYY-MM-DD' });
      }
      const fp = entryPath(date);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      return sendJson(res, 200, { ok: true });
    }

    // 读取配置（不返回 apiKey 明文，只返回是否已配置）
    if (p === '/api/config' && method === 'GET') {
      const cfg = readConfig();
      return sendJson(res, 200, {
        provider: cfg.ai.provider,
        baseUrl: cfg.ai.baseUrl,
        model: cfg.ai.model,
        configured: !!cfg.ai.apiKey
      });
    }

    // 保存配置
    if (p === '/api/config' && method === 'POST') {
      const body = await readBody(req);
      const cfg = readConfig();
      cfg.ai.provider = body.provider || cfg.ai.provider;
      cfg.ai.baseUrl = body.baseUrl !== undefined ? body.baseUrl : cfg.ai.baseUrl;
      cfg.ai.model = body.model || cfg.ai.model;
      if (body.apiKey) cfg.ai.apiKey = body.apiKey; // 只有填写了才更新，留空保留原值
      writeConfig(cfg);
      return sendJson(res, 200, { ok: true, configured: !!cfg.ai.apiKey });
    }

    // 其余走静态文件
    serveStatic(req, res, p);
  } catch (e) {
    sendJson(res, 500, { error: e.message || '服务器错误' });
  }
});

server.listen(PORT, () => {
  console.log('日记软件已启动');
  console.log('请在浏览器打开: http://localhost:' + PORT);
});
