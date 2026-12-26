/* 하루 기록 — 수면·단식·영양제·체중 (폰 화면) */
const APP_VERSION = '1.0.3';
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
const WD = '일월화수목금토';
$('#ver').textContent = APP_VERSION;
$('#updBox').innerHTML = window.updButton ? updButton(APP_VERSION) : '';

function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
function storeJSON(k, v) { if (v === undefined) { try { return JSON.parse(store(k) || 'null'); } catch (e) { return null; } } store(k, JSON.stringify(v)); }
function storageOk() { try { localStorage.setItem('dl_t', '1'); localStorage.removeItem('dl_t'); return true; } catch (e) { return false; } }
function stop(msg) { document.querySelectorAll('section').forEach((s) => (s.hidden = true)); const s = $('#stop'); s.style.display = 'block'; s.textContent = msg; }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }

// 카카오톡 등 앱 안 브라우저는 저장공간이 따로라 바깥 브라우저로
const UA = navigator.userAgent;
if (/KAKAOTALK/i.test(UA)) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); stop('카카오톡 안에서는 쓸 수 없습니다. ⋮ → "다른 브라우저로 열기"로 크롬·삼성인터넷에서 여세요.'); throw new Error('in-app'); }
if (/(NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\))/i.test(UA)) { stop('앱 안 브라우저에서는 쓸 수 없습니다. ⋮ → "다른 브라우저로 열기"로 여세요.'); throw new Error('in-app'); }

(function () { const m = location.hash.match(/[#&]a=([A-Za-z0-9_-]{20,})/); if (m) store('dl_api', m[1]); })();
const API_ID = store('dl_api');
const API = API_ID ? `https://script.google.com/macros/s/${API_ID}/exec` : '';
function deviceId() { let id = store('dl_device'); if (!id) { id = uid(); store('dl_device', id); } return id; }

function call(action, arg) {
  if (!API) return Promise.reject(new Error('서버 주소가 없습니다. 받은 링크로 다시 여세요.'));
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 30000);
  return fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ action, deviceId: deviceId() }, arg || {})), signal: ctl.signal })
    .then((r) => r.json()).then((r) => { if (!r || typeof r.ok !== 'boolean') throw 0; return r; })
    .catch(() => { const e = new Error('연결 안 됨'); e.offline = true; throw e; })
    .finally(() => clearTimeout(tm));
}

/* ── 시각 ── */
function fmtTs(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function parseTs(s) { const [a, b] = s.split(' '); const [y, mo, d] = a.split('-').map(Number); const [h, mi] = b.split(':').map(Number); return new Date(y, mo - 1, d, h, mi); }
function dur(ms) { const m = Math.max(0, Math.floor(ms / 60000)); return `${Math.floor(m / 60)}시간 ${m % 60}분`; }
function tick() { const d = new Date(); $('#clock').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()); $('#date').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`; render(); }

/* ── 상태: 서버 상태 + 아직 못 보낸 기록(대기열)을 합쳐서 그림 ── */
let S = storeJSON('dl_state') || { sleepOpen: null, fastOpen: null, lastWeight: null, today: [], supplements: ['영양제'], goalSleep: 7, goalFast: 16, goalWeight: null };
let Q = storeJSON('dl_queue') || [];
function saveQ() { storeJSON('dl_queue', Q); }
let stNo = 0; // 상태를 받은 횟수 — 먼저 물어본 상태가 늦게 와서 방금 보낸 기록을 지우지 않게
function setState(st) { if (!st) return; stNo++; S = st; storeJSON('dl_state', S); }

function view() {
  const v = JSON.parse(JSON.stringify(S));
  const todayStr = fmtTs(new Date()).slice(0, 10);
  Q.forEach((q) => {
    const r = { id: q.id, ts: q.ts, type: q.type, value: q.value || '', pending: true };
    if (q.type === '잠') v.sleepOpen = r; if (q.type === '기상') v.sleepOpen = null;
    if (q.type === '단식시작') v.fastOpen = r; if (q.type === '식사시작') v.fastOpen = null;
    if (q.type === '체중') v.lastWeight = r;
    if (q.ts.slice(0, 10) === todayStr && !v.today.some((x) => x.id === r.id)) v.today.unshift(r); // 답만 못 받고 이미 들어간 기록은 한 번만
  });
  v.today.sort((a, b) => (a.ts < b.ts ? 1 : -1));
  return v;
}

function render() {
  const v = view();
  const now = new Date();
  // 수면
  if (v.sleepOpen) {
    $('#sleepState').innerHTML = `잠든 지 <b>${dur(now - parseTs(v.sleepOpen.ts))}</b> <span class="muted">(${v.sleepOpen.ts.slice(11)}부터)</span>`;
    $('#bSleep').textContent = '☀️ 일어났어요'; $('#bSleep').classList.add('alt');
  } else {
    $('#sleepState').innerHTML = `<span class="muted">목표 ${v.goalSleep}시간 · 잘 때 누르세요</span>`;
    $('#bSleep').textContent = '😴 잘게요'; $('#bSleep').classList.remove('alt');
  }
  // 단식
  if (v.fastOpen) {
    const ms = now - parseTs(v.fastOpen.ts); const pct = Math.min(100, ms / (v.goalFast * 36000));
    $('#fastState').innerHTML = `단식 <b>${dur(ms)}</b> <span class="muted">/ 목표 ${v.goalFast}시간</span>`;
    $('#fastBar').style.width = pct + '%'; $('#fastBar').classList.toggle('full', pct >= 100);
    $('#bFast').textContent = pct >= 100 ? '🎉 식사 시작 (목표 달성)' : '🍽 식사 시작'; $('#bFast').classList.add('alt');
  } else {
    $('#fastState').innerHTML = `<span class="muted">마지막 식사 끝나면 누르세요</span>`;
    $('#fastBar').style.width = '0'; $('#bFast').textContent = '⏱ 단식 시작'; $('#bFast').classList.remove('alt');
  }
  // 영양제
  const box = $('#supps'); const html = v.supplements.map((s) => {
    const t = v.today.find((r) => r.type === '영양제' && r.value === s);
    return `<button data-supp="${esc(s)}" class="${t ? 'done' : ''}">${t ? '✓ ' : ''}${esc(s)}<small>${t ? t.ts.slice(11) + ' 먹음' : '먹었으면 누르기'}</small></button>`;
  }).join('');
  if (box.innerHTML !== html) box.innerHTML = html;
  // 체중
  $('#lastKg').textContent = v.lastWeight ? `마지막 ${v.lastWeight.value}kg (${v.lastWeight.ts.slice(5)})${v.goalWeight ? ` · 목표 ${v.goalWeight}kg` : ''}` : (v.goalWeight ? `목표 ${v.goalWeight}kg` : '');
  // 오늘 기록
  const NAME = { 잠: '😴 잠', 기상: '☀️ 기상', 단식시작: '⏱ 단식 시작', 식사시작: '🍽 식사 시작', 영양제: '💊', 체중: '⚖️' };
  const list = v.today.map((r) => `<li><span>${r.ts.slice(11)} ${NAME[r.type] || r.type} ${esc(r.type === '체중' ? r.value + 'kg' : r.type === '영양제' ? r.value : '')} ${r.pending ? '<span class="pend">전송 대기</span>' : ''}</span><button class="x" data-undo="${r.id}">취소</button></li>`).join('') || '<li class="muted">아직 없음</li>';
  if ($('#todayList').innerHTML !== list) $('#todayList').innerHTML = list;
  $('#sync').textContent = Q.length ? `⏳ 아직 못 보낸 기록 ${Q.length}건을 폰에 보관 중 — 연결되면 자동으로 보냅니다` : '';
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function msg(t, ok) { const m = $('#msg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'no'); }

/* ── 기록 보내기 (실패하면 대기열에 남겨 다시) ── */
let flushing = false;
// 다시 보내도 소용없는 거절만 버린다. '잠시 후 다시…' 같은 서버 사정이면 폰에 남겨 두고 다시 보낸다
const HOPELESS = /알 수 없는|ID 오류|시각 형식 오류|미래 시각|40일보다|체중은/;
async function flush() {
  if (flushing || !Q.length) return;
  flushing = true;
  try {
    while (Q.length) {
      const q = Q[0];
      const r = await call('add', { id: q.id, type: q.type, ts: q.ts, value: q.value });
      if (r.ok) { Q.shift(); saveQ(); setState(r.state); if (r.registered) msg('이 휴대폰이 등록되었습니다', true); }
      else if (HOPELESS.test(r.msg)) { Q.shift(); saveQ(); msg('기록 안 됨: ' + r.msg); } // 서버가 거부한 건 다시 보내지 않음
      else { msg('아직 못 보냈습니다: ' + (r.msg || '서버 오류')); break; }
      render();
    }
  } catch (e) { /* 연결 안 됨: 다음 기회에 */ }
  flushing = false; render();
}

function when() {
  if (!$('#useTime').checked || !$('#when').value) return fmtTs(new Date());
  return $('#when').value.replace('T', ' ').slice(0, 16);
}
function record(type, value) {
  const ts = when();
  if (parseTs(ts) - new Date() > 5 * 60000) return msg('미래 시각은 기록할 수 없습니다.');
  Q.push({ id: uid(), type, ts, value: value == null ? '' : String(value) });
  saveQ(); render(); msg(`${ts.slice(11)} 기록했습니다`, true);
  if ($('#useTime').checked) { $('#useTime').checked = false; $('#when').hidden = true; }
  flush();
}

$('#bSleep').onclick = () => record(view().sleepOpen ? '기상' : '잠');
$('#bFast').onclick = () => record(view().fastOpen ? '식사시작' : '단식시작');
$('#supps').onclick = (e) => { const b = e.target.closest('[data-supp]'); if (b) record('영양제', b.getAttribute('data-supp')); };
$('#bKg').onclick = () => { const kg = Number($('#kg').value); if (!(kg >= 20 && kg <= 300)) return msg('체중을 숫자로 넣어 주세요 (예: 72.4)'); record('체중', Math.round(kg * 10) / 10); $('#kg').value = ''; };
$('#useTime').onchange = () => { $('#when').hidden = !$('#useTime').checked; if ($('#useTime').checked) $('#when').value = fmtTs(new Date()).replace(' ', 'T'); };
$('#todayList').onclick = async (e) => {
  const b = e.target.closest('[data-undo]'); if (!b) return;
  const id = b.getAttribute('data-undo');
  const qi = Q.findIndex((q) => q.id === id);
  if (qi === 0 && flushing) return msg('지금 보내는 중입니다. 잠시 뒤 다시 눌러 주세요'); // 보내는 중에 빼면 다음 기록이 대신 지워짐
  if (qi >= 0) { Q.splice(qi, 1); saveQ(); render(); return msg('취소했습니다', true); }
  if (!confirm('이 기록을 취소할까요?')) return;
  try { const r = await call('undo', { id }); if (r.ok) { setState(r.state); render(); msg('취소했습니다', true); } else msg(r.msg); }
  catch (er) { msg('인터넷 연결 후 다시 눌러 주세요'); }
};

/* ── 탭 ── */
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x === b));
  ['home', 'report', 'settings'].forEach((t) => ($('#tab-' + t).hidden = t !== b.dataset.tab));
  if (b.dataset.tab === 'report') loadReport();
  if (b.dataset.tab === 'settings') fillSettings();
}));

/* ── 리포트 ── */
(function () { const d = new Date(); const opts = []; for (let i = 0; i < 6; i++) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); opts.push(`<option value="${x.getFullYear()}-${pad(x.getMonth() + 1)}">${x.getFullYear()}년 ${x.getMonth() + 1}월</option>`); } $('#ym').innerHTML = opts.join(''); })();
$('#bReport').onclick = () => loadReport();
let repNo = 0; // 늦게 온 지난번 달이 지금 고른 달을 덮어쓰지 않게
async function loadReport() {
  const no = ++repNo, out = $('#reportOut'); out.innerHTML = '<div class="card muted">불러오는 중…</div>';
  try { const r = await call('report', { ym: $('#ym').value }); if (no !== repNo) return; if (!r.ok) throw new Error(r.msg); out.innerHTML = reportHtml(r.report); }
  catch (e) { if (no === repNo) out.innerHTML = `<div class="card msg no">${esc(e.offline ? '인터넷 연결 후 다시 눌러 주세요' : e.message)}</div>`; }
}
function bars(list, key, goal, max) {
  const top = Math.max(max || 0, goal || 0, ...list.map((x) => x[key])) || 1;
  return `<div class="chart">${goal ? `<div class="goal" style="bottom:${(goal / top) * 100}%"></div>` : ''}${list.map((x) => `<span class="${goal && x[key] >= goal ? 'hit' : ''}" style="height:${(x[key] / top) * 100}%" title="${x.date} ${x[key]}"></span>`).join('')}</div>`;
}
function reportHtml(R) {
  const [y, m] = R.ym.split('-').map(Number);
  const kpi = (v, k) => `<div class="kpi"><div class="v">${v == null ? '-' : v}</div><div class="k">${k}</div></div>`;
  const s = R.sleep, f = R.fast, sp = R.supp, w = R.weight;
  const first = new Date(y, m - 1, 1).getDay();
  let cal = '<div class="cal">' + '<div>일</div><div>월</div><div>화</div><div>수</div><div>목</div><div>금</div><div>토</div>' + '<div style="background:none"></div>'.repeat(first);
  for (let d = 1; d <= R.daysInMonth; d++) {
    const dt = `${R.ym}-${pad(d)}`; const got = sp.byDate[dt] ? Object.keys(sp.byDate[dt]).length : 0;
    cal += `<div class="${got && got >= sp.names.length ? 'all' : got ? 'some' : ''}">${d}</div>`;
  }
  cal += '</div>';
  return `
  <div class="card"><h2>${y}년 ${m}월 한눈에 (${R.days}일 기준)</h2><div class="kpis">
    ${kpi(s.avgHours != null ? s.avgHours + '시간' : null, '평균 수면')}
    ${kpi(s.nights ? `${s.goalNights}/${s.nights}밤` : null, `${R.goals.sleep}시간 이상 잔 밤`)}
    ${kpi(f.count ? `${f.success}/${f.count}번` : null, `${R.goals.fast}시간 단식 성공`)}
    ${kpi(sp.rate != null ? sp.rate + '%' : null, '영양제 다 먹은 날')}
    ${kpi(w.end != null ? w.end + 'kg' : null, '마지막 체중')}
    ${kpi(w.change != null ? (w.change > 0 ? '+' : '') + w.change + 'kg' : null, '이번 달 변화')}
  </div></div>
  <div class="card"><h2>😴 수면</h2><div class="muted">평균 ${s.avgBed || '-'} 취침 · ${s.avgWake || '-'} 기상 · 최장 ${s.best ?? '-'}시간 · 최단 ${s.worst ?? '-'}시간</div>${s.list.length ? bars(s.list, 'hours', R.goals.sleep) : '<div class="muted">기록 없음</div>'}</div>
  <div class="card"><h2>⏱ 단식</h2><div class="muted">평균 ${f.avgHours ?? '-'}시간 · 최장 ${f.best ?? '-'}시간</div>${f.list.length ? bars(f.list, 'hours', R.goals.fast) : '<div class="muted">기록 없음</div>'}</div>
  <div class="card"><h2>💊 영양제</h2><div class="muted">${sp.names.map((n) => `${esc(n)} ${sp.count[n] || 0}일`).join(' · ')}</div>${cal}</div>
  <div class="card"><h2>⚖️ 체중</h2><div class="muted">시작 ${w.start ?? '-'} → 끝 ${w.end ?? '-'}kg · 최저 ${w.min ?? '-'} · 최고 ${w.max ?? '-'}${R.goals.weight ? ` · 목표 ${R.goals.weight}kg` : ''}</div>${w.list.length ? bars(w.list.map((x) => ({ date: x.date, kg: x.kg - (w.min - 1) })), 'kg') : '<div class="muted">기록 없음</div>'}</div>`;
}

/* ── 설정 ── */
function fillSettings() { const v = view(); $('#sSupp').value = v.supplements.join(', '); $('#sSleep').value = v.goalSleep; $('#sFast').value = v.goalFast; $('#sWeight').value = v.goalWeight || ''; $('#dev').textContent = deviceId().slice(0, 8); }
$('#bSave').onclick = async () => {
  const m = $('#setMsg'); m.className = 'msg'; m.textContent = '저장 중…';
  try {
    const r = await call('settings', { supplements: $('#sSupp').value, goalSleep: $('#sSleep').value, goalFast: $('#sFast').value, goalWeight: $('#sWeight').value });
    if (!r.ok) throw new Error(r.msg); setState(r.state); render(); m.className = 'msg ok'; m.textContent = '저장했습니다';
  } catch (e) { m.className = 'msg no'; m.textContent = e.offline ? '인터넷 연결 후 다시 눌러 주세요' : e.message; }
};

/* ── 시작 ── */
if (!API) stop('서버 주소가 없습니다. 받은 "하루 기록" 링크를 눌러 다시 여세요.');
else if (!storageOk()) stop('이 브라우저는 저장이 안 됩니다. 시크릿 모드를 끄고 일반 창에서 여세요.');
else {
  tick(); setInterval(tick, 20000);
  // 등록 안 된 기기만 막는다. 서버가 잠깐 바쁜 것이면 저장된 화면을 그대로 쓴다
  const loadState = () => { const no = stNo; return call('state').then((r) => { if (r.ok) { if (no === stNo) setState(r.state); if (r.registered) msg('이 휴대폰이 등록되었습니다', true); } else if (/기기/.test(r.msg)) stop(r.msg); else msg('서버에서 새 기록을 받지 못했습니다: ' + (r.msg || '서버 오류')); render(); }); };
  loadState().then(flush)
    .catch(() => { render(); });
  window.addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadState().catch(() => {}); flush(); } });
  setInterval(() => { if (Q.length && !document.hidden) flush(); }, 30000); // 답이 늦어 끊긴 뒤에도 화면을 켜 두면 다시 보낸다
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
