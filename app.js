/* מאמן כושר אישי — לוגיקה */
const STORE_KEY = 'matzav_state_v1';
const MODEL = 'gemini-3.5-flash-lite'; // מודל נוכחי של Gemini. אם הוא מתחלף — משנים רק את השורה הזו.
const API = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent';

const DEFAULT_PLAN = {
  level: 'שלב 1',
  title: 'אימון פתיחה',
  note: '3 סטים בכל תרגיל. בערך 20 דקות.',
  exercises: [
    { name: 'חימום — סיבוב ידיים וכתפיים', detail: '30 שניות לכל כיוון' },
    { name: 'תלייה על מתח', detail: '3 סטים של 10 שניות' },
    { name: 'מתח עם קפיצה קטנה (שלילי)', detail: '3 סטים של 3 ירידות איטיות' },
    { name: 'שכיבות סמיכה על ברכיים', detail: '3 סטים של 5 חזרות' },
    { name: 'סקוואט בלי משקל', detail: '3 סטים של 10 חזרות' },
    { name: 'פלאנק', detail: '3 סטים של 15 שניות' },
    { name: 'מתיחות לסיום', detail: '5 דקות' }
  ]
};

const state = load();

function load() {
  const base = {
    profile: { age: 12, height: '', weight: '', pullups: 0, days: 3 },
    apiKey: '',
    plan: null,
    doneToday: {},
    sessionDate: '',
    logs: [],
    measures: [],
    chat: []
  };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);
    return {
      ...base,
      ...saved,
      profile: { ...base.profile, ...(saved.profile || {}) },
      logs: saved.logs || [],
      measures: saved.measures || [],
      chat: saved.chat || []
    };
  } catch (e) {
    return base;
  }
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
}

const $ = (id) => document.getElementById(id);
const todayStr = () => new Date().toISOString().slice(0, 10);
const hasKey = () => !!(state.apiKey && state.apiKey.trim().length > 10);

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 2600);
}

/* ---------- ניווט ---------- */
const screens = ['train', 'progress', 'coach', 'settings'];
function show(name) {
  screens.forEach((s) => {
    const el = $('screen-' + s);
    if (el) el.classList.toggle('hidden', s !== name);
  });
  document.querySelectorAll('.tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.screen === name);
  });
  if (name === 'progress') renderProgress();
  if (name === 'coach') renderChat();
  if (name === 'settings') renderSettings();
  window.scrollTo({ top: 0 });
}

/* ---------- אימון ---------- */
function currentPlan() {
  return state.plan && state.plan.exercises && state.plan.exercises.length
    ? state.plan
    : DEFAULT_PLAN;
}

function renderTrain() {
  const plan = currentPlan();
  $('planLevel').textContent = plan.level || (state.plan ? 'אישי' : 'שלב 1');
  $('planTitle').textContent = plan.title || 'אימון';
  $('planNote').textContent = plan.note || '';

  const list = $('exerciseList');
  list.innerHTML = '';
  plan.exercises.forEach((ex, i) => {
    const done = !!state.doneToday[i];
    const row = document.createElement('div');
    row.className = 'ex' + (done ? ' done' : '');
    row.innerHTML =
      '<div><b></b><small></small></div>' +
      '<button class="check" aria-label="סמן כבוצע">' + (done ? '✓' : '') + '</button>';
    row.querySelector('b').textContent = ex.name;
    row.querySelector('small').textContent = ex.detail || '';
    row.querySelector('.check').addEventListener('click', () => {
      state.doneToday[i] = !state.doneToday[i];
      save();
      renderTrain();
    });
    list.appendChild(row);
  });
}

async function makeNewPlan() {
  if (!hasKey()) {
    state.plan = DEFAULT_PLAN;
    state.doneToday = {};
    save();
    renderTrain();
    toast('הוספת מפתח Gemini כדי לקבל תוכנית אישית');
    return;
  }
  const btn = $('newPlanBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>בונה...';
  try {
    const p = state.profile;
    const text =
      'בנה לי אימון אחד להיום. גיל ' + p.age +
      ', גובה ' + (p.height || 'לא ידוע') + ' ס״מ' +
      ', משקל ' + (p.weight || 'לא ידוע') + ' ק״ג' +
      ', מצליח ' + (p.pullups || 0) + ' מתח ברצף' +
      ', מתאמן ' + p.days + ' פעמים בשבוע, מתחיל ודי חלש כרגע.';
    const json = await callGemini(text, 'plan');
    const plan = normalizePlan(json);
    state.plan = plan;
    state.doneToday = {};
    save();
    renderTrain();
    toast('תוכנית חדשה מוכנה');
  } catch (e) {
    toast('לא הצלחתי לבנות תוכנית. נסה שוב.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'אימון חדש ✨';
  }
}

function normalizePlan(json) {
  if (!json || !Array.isArray(json.exercises) || !json.exercises.length) {
    throw new Error('bad plan');
  }
  return {
    level: typeof json.level === 'string' ? json.level : 'אישי',
    title: typeof json.title === 'string' ? json.title : 'אימון שלי',
    note: typeof json.note === 'string' ? json.note : '',
    exercises: json.exercises.slice(0, 10).map((e) => ({
      name: String(e.name || 'תרגיל'),
      detail: String(e.detail || '')
    }))
  };
}

function finishWorkout() {
  const plan = currentPlan();
  const doneCount = Object.keys(state.doneToday).filter((k) => state.doneToday[k] === true).length;
  if (!doneCount) {
    toast('סמן קודם מה עשית');
    return;
  }
  state.logs.unshift({
    date: todayStr(),
    title: plan.title || 'אימון',
    done: doneCount,
    total: plan.exercises.length,
    kind: 'אימון'
  });
  state.logs = state.logs.slice(0, 60);
  state.doneToday = {};
  save();
  renderTrain();
  toast('כל הכבוד! ' + doneCount + ' תרגילים נשמרו');
}

/* ---------- התקדמות ---------- */
function renderProgress() {
  const best = state.measures.reduce((m, x) => Math.max(m, x.value || 0), 0);
  $('statPullups').textContent = Math.max(best, Number(state.profile.pullups) || 0);
  $('statWorkouts').textContent = state.logs.filter((l) => l.kind === 'אימון').length;
  $('statStreak').textContent = streak();

  const hist = $('historyList');
  hist.innerHTML = '';
  const items = [...state.logs].slice(0, 12);
  if (!items.length) {
    hist.innerHTML = '<p class="muted small">עוד אין אימונים. תתחיל מהיום!</p>';
    return;
  }
  items.forEach((l) => {
    const row = document.createElement('div');
    row.className = 'ex';
    row.innerHTML = '<div><b></b><small></small></div>';
    row.querySelector('b').textContent = l.title || 'אימון';
    row.querySelector('small').textContent =
      l.date + (l.kind === 'אימון' ? ' · ' + l.done + '/' + l.total + ' תרגילים' : '');
    hist.appendChild(row);
  });
}

function streak() {
  const days = new Set(
    state.logs.filter((l) => l.kind === 'אימון').map((l) => l.date)
  );
  let n = 0;
  const d = new Date();
  for (let i = 0; i < 400; i++) {
    const key = d.toISOString().slice(0, 10);
    if (days.has(key)) n++;
    else if (i > 0) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

function savePullup() {
  const v = Number($('pullupInput').value);
  if (isNaN(v) || v < 0) { toast('כתוב מספר'); return; }
  state.profile.pullups = v;
  state.measures.unshift({ date: todayStr(), value: v });
  state.measures = state.measures.slice(0, 60);
  save();
  $('pullupInput').value = '';
  renderProgress();
  toast('נשמר: ' + v + ' מתח');
}

/* ---------- מאמן ---------- */
let pendingPhoto = null;

function renderChat() {
  const log = $('chatLog');
  log.innerHTML = '';
  if (!state.chat.length) {
    addMsg('ai', 'היי! אני המאמן שלך. שאל אותי כל דבר על אימון, מתח, או איך להתחזק.');
  } else {
    state.chat.forEach((m) => addMsg(m.role === 'me' ? 'me' : 'ai', m.text));
  }
  log.scrollTop = log.scrollHeight;
}

function addMsg(kind, text) {
  const log = $('chatLog');
  const div = document.createElement('div');
  div.className = 'msg ' + kind;
  div.textContent = text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}

function pushChat(role, text) {
  state.chat.push({ role, text });
  state.chat = state.chat.slice(-30);
  save();
}

async function askCoach() {
  const q = $('question').value.trim();
  if (!q && !pendingPhoto) { toast('כתוב שאלה או הוסף תמונה'); return; }
  if (!hasKey()) { toast('צריך מפתח Gemini בהגדרות'); return; }

  const shown = q || 'מה אפשר לעשות במקום הזה?';
  addMsg('me', shown + (pendingPhoto ? ' (עם תמונה)' : ''));
  pushChat('me', shown);
  $('question').value = '';

  const btn = $('askBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>חושב...';
  const typing = addMsg('ai', '...');

  try {
    const reply = await callGemini(q || 'תסתכל על מקום האימון בתמונה ותגיד לי מה אפשר לעשות שם.', 'chat', pendingPhoto);
    typing.remove();
    addMsg('ai', reply);
    pushChat('ai', reply);
  } catch (e) {
    typing.remove();
    addMsg('note', 'לא הצלחתי לקבל תשובה. בדוק את המפתח או את האינטרנט.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'שאל';
  }
}

function handlePhoto(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 1024;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/jpeg', 0.8);
      pendingPhoto = { mime: 'image/jpeg', data: dataUrl.split(',')[1] };
      $('photoPreview').src = dataUrl;
      $('photoPreviewWrap').classList.remove('hidden');
      toast('התמונה מוכנה לשליחה');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

/* ---------- Gemini ---------- */
const SYSTEM = [
  'אתה מאמן כושר סבלני שמדבר עברית פשוטה עם ילד בן 12 שמתחיל להתאמן והוא חלש כרגע.',
  'כללים שאסור לשבור:',
  '1. רק תרגילי משקל גוף. בלי משקולות כבדות, בלי מכונות, בלי תוספים.',
  '2. אסור להתייחס למראה הגוף, למשקל או לגובה שלו בצורה שיפוטית. בלי מילים כמו שמן, רזה מדי, צריך לרזות.',
  '3. אסור לתת עצות תזונה, דיאטה או קלוריות. אפשר רק להגיד לאכול רגיל ולשתות מים.',
  '4. כל תוכנית חייבת לכלול חימום, 3 סטים בערך, ומתיחות. תזכיר לנוח יום בין אימונים.',
  '5. תגיד לו להפסיק אם כואב, ולספר להורה או למורה לספורט.',
  '6. תשובות קצרות: עד 120 מילים. טון מעודד. בלי הבטחות על תוצאות.',
  '7. אם הוא שולח תמונה של הגוף שלו, תגיד בעדינות לא לשלוח תמונות גוף, ותענה רק על אימון.'
].join('\n');

async function callGemini(userText, mode, photo) {
  const p = state.profile;
  const profileLine =
    'הפרטים שלו: גיל ' + p.age + ', גובה ' + (p.height || '?') + ' ס״מ, משקל ' +
    (p.weight || '?') + ' ק״ג, מתח ברצף: ' + (p.pullups || 0) +
    ', אימונים בשבוע: ' + p.days + '.';
  const parts = [{ text: profileLine + '\n' + userText }];
  if (photo) parts.push({ inline_data: { mime_type: photo.mime, data: photo.data } });

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 900 }
  };
  if (mode === 'plan') {
    body.generationConfig.responseMimeType = 'application/json';
    parts[0].text +=
      '\n\nהחזר JSON בלבד במבנה: {"level":"...","title":"...","note":"...","exercises":[{"name":"...","detail":"..."}]}';
  }

  const res = await fetch(API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': state.apiKey.trim()
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error('Gemini ' + res.status + ' ' + t.slice(0, 120));
  }
  const data = await res.json();
  const out = ((data.candidates || [])[0] || {});
  const textParts = ((out.content || {}).parts || []).map((x) => x.text || '').join('');
  if (!textParts) throw new Error('empty');
  if (mode === 'plan') return parseJson(textParts);
  return textParts.trim();
}

function parseJson(text) {
  try { return JSON.parse(text); } catch (e) {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) {} }
  throw new Error('bad json');
}

/* ---------- הגדרות ---------- */
function renderSettings() {
  const p = state.profile;
  $('fAge').value = p.age || '';
  $('fHeight').value = p.height || '';
  $('fWeight').value = p.weight || '';
  $('fPullups').value = p.pullups || 0;
  $('fDays').value = String(p.days || 3);
  $('fKey').value = state.apiKey || '';
  $('keyState').textContent = hasKey() ? 'יש מפתח שמור במכשיר.' : 'אין מפתח שמור.';
}

function saveProfile() {
  state.profile = {
    age: Number($('fAge').value) || 12,
    height: Number($('fHeight').value) || '',
    weight: Number($('fWeight').value) || '',
    pullups: Number($('fPullups').value) || 0,
    days: Number($('fDays').value) || 3
  };
  save();
  renderHeader();
  toast('הפרטים נשמרו');
}

function renderHeader() {
  const h = new Date().getHours();
  const hi = h < 12 ? 'בוקר טוב' : h < 18 ? 'היי' : 'ערב טוב';
  $('greeting').textContent = hi + ' 👋';
  $('subtitle').textContent = hasKey()
    ? 'המאמן שלך מוכן'
    : 'בלי מפתח — יש לך תוכנית בסיסית';
}

/* ---------- אתחול ---------- */
document.querySelectorAll('.tab').forEach((b) =>
  b.addEventListener('click', () => show(b.dataset.screen))
);
$('settingsBtn').addEventListener('click', () => show('settings'));
$('newPlanBtn').addEventListener('click', makeNewPlan);
$('finishBtn').addEventListener('click', finishWorkout);
$('savePullup').addEventListener('click', savePullup);
$('askBtn').addEventListener('click', askCoach);
$('saveProfile').addEventListener('click', saveProfile);
$('saveKey').addEventListener('click', () => {
  state.apiKey = $('fKey').value.trim();
  save();
  renderSettings();
  renderHeader();
  toast(state.apiKey ? 'המפתח נשמר' : 'לא הוזן מפתח');
});
$('clearKey').addEventListener('click', () => {
  state.apiKey = '';
  save();
  renderSettings();
  renderHeader();
  toast('המפתח נמחק');
});
$('photoInput').addEventListener('change', (e) => handlePhoto(e.target.files[0]));
$('clearPhoto').addEventListener('click', () => {
  pendingPhoto = null;
  $('photoPreview').removeAttribute('src');
  $('photoPreviewWrap').classList.add('hidden');
});

if (state.sessionDate !== todayStr()) {
  state.doneToday = {};
  state.sessionDate = todayStr();
  save();
}
renderHeader();
renderTrain();
renderProgress();
