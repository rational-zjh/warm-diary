// 暖日日记 - 前端逻辑
const state = {
  year: new Date().getFullYear(),
  month: new Date().getMonth(),   // 0-11
  selectedDate: null,             // 'YYYY-MM-DD'
  monthEntries: [],               // 当前月有记录的日期数组
  currentEntry: { date: null, content: '', translation: '' }
};

// ---------- 工具 ----------
function pad(n) { return String(n).padStart(2, '0'); }
function dateKey(y, m, d) { return `${y}-${pad(m + 1)}-${pad(d)}`; }
function todayKey() { const t = new Date(); return dateKey(t.getFullYear(), t.getMonth(), t.getDate()); }
function monthKey() { return `${state.year}-${pad(state.month + 1)}`; }

const monthNames = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
const weekdayFull = ['日','一','二','三','四','五','六'];

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}

function getEl(id) { return document.getElementById(id); }

// ---------- 日历渲染 ----------
async function renderCalendar() {
  const grid = getEl('calendarGrid');
  grid.innerHTML = '';
  getEl('monthTitle').textContent = `${state.year}年 ${monthNames[state.month]}`;

  // 当月有记录日期
  const { dates } = await api('/api/entries?month=' + monthKey()).catch(() => ({ dates: [] }));
  state.monthEntries = dates;

  const year = state.year, m = state.month;
  const first = new Date(year, m, 1);
  // 周一为一周第一天：JS getDay() 周日=0，需要偏移
  let lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, m + 1, 0).getDate();
  const prevMonthDays = new Date(year, m, 0).getDate();

  const today = todayKey();

  // 上月补位
  for (let i = lead - 1; i >= 0; i--) {
    grid.appendChild(makeDayCell(year, m - 1, prevMonthDays - i, true));
  }
  // 当月
  for (let d = 1; d <= daysInMonth; d++) {
    grid.appendChild(makeDayCell(year, m, d, false));
  }
  // 下月补位（补齐到完整一行）
  const total = lead + daysInMonth;
  const tail = (7 - (total % 7)) % 7;
  for (let i = 1; i <= tail; i++) {
    grid.appendChild(makeDayCell(year, m + 1, i, true));
  }
}

function makeDayCell(year, m, day, other) {
  const key = dateKey(year, m, day);
  const cell = document.createElement('div');
  cell.className = 'day';
  if (other) cell.classList.add('other-month');
  if (state.monthEntries.includes(key)) cell.classList.add('has-entry');
  if (key === todayKey()) cell.classList.add('today');
  if (key === state.selectedDate) cell.classList.add('selected');
  cell.textContent = day;
  cell.title = `${year}-${pad(m + 1)}-${pad(day)}`;
  cell.addEventListener('click', () => selectDate(key));
  return cell;
}

// ---------- 选择某天 ----------
async function selectDate(key) {
  state.selectedDate = key;
  renderCalendar();
  const entry = await api('/api/entry?date=' + key).catch(() => null) || { date: key, content: '', translation: '' };
  state.currentEntry = entry;
  fillDetail(entry);
}

function fillDetail(entry) {
  const d = entry.date.split('-');
  getEl('detailDate').textContent = `${d[0]}年${Number(d[1])}月${Number(d[2])}日`;
  const dt = new Date(d[0], Number(d[1]) - 1, Number(d[2]));
  getEl('detailDateFull').textContent = '星期' + weekdayFull[dt.getDay()];
  getEl('entryInput').value = entry.content || '';
  const out = getEl('translationOutput');
  out.classList.remove('loading');
  out.textContent = entry.translation || '点击下方"翻译成英文"按钮，AI 会把上面的内容翻译成英语。';
  const speakBtn = getEl('speakBtn');
  const hasTranslation = entry.translation && entry.translation !== '点击下方"翻译成英文"按钮，AI 会把上面的内容翻译成英语。';
  speakBtn.disabled = !hasTranslation;
  speakBtn.textContent = '朗读英文';
  speakBtn.classList.remove('speaking');
  if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
}

// ---------- 保存 / 删除 ----------
async function saveEntry() {
  const content = getEl('entryInput').value.trim();
  if (!content) { toast('内容为空，先写点什么吧'); return; }
  const entry = {
    date: state.selectedDate || todayKey(),
    content,
    translation: state.currentEntry.translation || ''
  };
  await api('/api/entry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry)
  });
  state.currentEntry = entry;
  toast('已保存 ✓');
  renderCalendar();
}

async function deleteEntry() {
  if (!state.selectedDate) return;
  if (!confirm('确定删除这一天的记录吗？')) return;
  await api('/api/entry?date=' + state.selectedDate, { method: 'DELETE' });
  state.currentEntry = { date: state.selectedDate, content: '', translation: '' };
  getEl('entryInput').value = '';
  getEl('translationOutput').textContent = '';
  toast('已删除');
  renderCalendar();
}

// ---------- 翻译 ----------
async function doTranslate() {
  const content = getEl('entryInput').value.trim();
  if (!content) { toast('先写点内容再翻译吧'); return; }
  const out = getEl('translationOutput');
  out.classList.add('loading');
  out.textContent = '正在翻译，请稍候…';
  getEl('translateBtn').disabled = true;
  try {
    const { translation } = await api('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
    out.classList.remove('loading');
    out.textContent = translation;
    state.currentEntry.translation = translation;
    getEl('speakBtn').disabled = false;
    getEl('speakBtn').textContent = '朗读英文';
    getEl('speakBtn').classList.remove('speaking');
  } catch (e) {
    out.classList.remove('loading');
    out.textContent = '';
    const msg = e.message || '翻译失败';
    // 只有确实是配置问题（缺 Key / 接口地址 / 模型名 / 认证失败）才弹出设置窗口
    if (/尚未配置|接口地址|模型名称|API Key|401|403/.test(msg)) openSettings();
    toast(msg.length > 120 ? msg.slice(0, 120) + '…' : msg);
  } finally {
    getEl('translateBtn').disabled = false;
  }
}

// ---------- 朗读 ----------
function speakTranslation() {
  const text = getEl('translationOutput').textContent;
  if (!text || text.includes('翻译成英文') || text.includes('正在翻译')) return;
  const btn = getEl('speakBtn');
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    btn.textContent = '朗读英文';
    btn.classList.remove('speaking');
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  utterance.onend = () => {
    btn.textContent = '朗读英文';
    btn.classList.remove('speaking');
  };
  utterance.onerror = () => {
    btn.textContent = '朗读英文';
    btn.classList.remove('speaking');
  };
  window.speechSynthesis.speak(utterance);
  btn.textContent = '停止朗读';
  btn.classList.add('speaking');
}

// ---------- 提示 ----------
let toastTimer;
function toast(msg) {
  const el = getEl('toast');
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.textContent = ''), 2500);
}

// ---------- AI 设置 ----------
async function refreshAiStatus() {
  const cfg = await api('/api/config').catch(() => ({ configured: false }));
  const el = getEl('aiStatus');
  if (cfg.configured) { el.textContent = 'AI 已配置'; el.classList.add('on'); }
  else { el.textContent = 'AI 未配置'; el.classList.remove('on'); }
}

async function openSettings() {
  const cfg = await api('/api/config').catch(() => ({ provider: 'openai', baseUrl: '', model: '' }));
  getEl('cfgProvider').value = cfg.provider || 'openai';
  getEl('cfgApiKey').value = '';
  getEl('cfgModel').value = cfg.model || '';
  getEl('cfgBaseUrl').value = cfg.baseUrl || '';
  getEl('settingsModal').classList.remove('hidden');
}

async function saveSettings() {
  const provider = getEl('cfgProvider').value;
  const baseUrl = getEl('cfgBaseUrl').value.trim();
  const model = getEl('cfgModel').value.trim();
  if (provider === 'custom' && !baseUrl) {
    toast('选择自定义时，请填写接口地址（baseUrl）');
    return;
  }
  const body = {
    provider,
    apiKey: getEl('cfgApiKey').value,      // 留空表示不修改
    model,
    baseUrl
  };
  try {
    await api('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    getEl('settingsModal').classList.add('hidden');
    refreshAiStatus();
    toast('AI 设置已保存');
  } catch (e) {
    toast(e.message || '保存失败，请重试');
  }
}

// ---------- 事件绑定 ----------
function bindEvents() {
  getEl('prevMonth').addEventListener('click', () => { state.month--; if (state.month < 0) { state.month = 11; state.year--; } renderCalendar(); });
  getEl('nextMonth').addEventListener('click', () => { state.month++; if (state.month > 11) { state.month = 0; state.year++; } renderCalendar(); });
  getEl('todayBtn').addEventListener('click', async () => {
    const t = new Date();
    state.year = t.getFullYear(); state.month = t.getMonth();
    await renderCalendar();
    selectDate(todayKey());
  });
  getEl('saveBtn').addEventListener('click', saveEntry);
  getEl('deleteBtn').addEventListener('click', deleteEntry);
  getEl('translateBtn').addEventListener('click', doTranslate);
  getEl('speakBtn').addEventListener('click', speakTranslation);
  getEl('settingsBtn').addEventListener('click', openSettings);
  getEl('cfgSave').addEventListener('click', saveSettings);
  getEl('cfgCancel').addEventListener('click', () => getEl('settingsModal').classList.add('hidden'));
  getEl('cfgClose').addEventListener('click', () => getEl('settingsModal').classList.add('hidden'));
  // 注意：点击遮罩层不关闭设置弹窗，只能通过右上角的「×」或「取消」关闭。
}

// ---------- 初始化 ----------
async function init() {
  bindEvents();
  refreshAiStatus();
  state.selectedDate = todayKey();
  await renderCalendar();
  selectDate(todayKey());
}

init();
