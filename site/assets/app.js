/* 陇原招考 — 前端逻辑（无依赖） */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const TODAY = startOfDay(new Date());
  let JOBS = (window.JOBS || []).map(normalize);

  /* ---------------------------------------------------------------- 工具 */
  function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function parseDate(s) {
    if (!s) return null;
    const m = String(s).match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
  }
  function fmt(s, withTime) {
    const d = parseDate(s);
    if (!d) return s || '';
    const y = d.getFullYear(), now = new Date().getFullYear();
    const md = `${d.getMonth() + 1}月${d.getDate()}日`;
    let out = y === now ? md : `${y}年${md}`;
    if (withTime && /\d{1,2}:\d{2}/.test(String(s))) {
      out += ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    return out;
  }
  function fmtExam(v) {
    if (!has(v)) return '';
    return String(v).replace(/(\d{4})-(\d{1,2})-(\d{1,2})/, (m, y, mo, d) => {
      const sameYear = +y === new Date().getFullYear();
      return sameYear ? `${+mo}月${+d}日` : `${y}年${+mo}月${+d}日`;
    });
  }
  function shortRange(a, b) {
    const da = parseDate(a), db = parseDate(b);
    if (!da && !db) return '';
    if (da && !db) return `${fmt(a, true)} 起`;
    if (!da && db) return `截止 ${fmt(b, true)}`;
    const sameMonth = da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear();
    return sameMonth ? `${da.getMonth() + 1}月${da.getDate()}日–${db.getDate()}日`
                     : `${fmt(a)} – ${fmt(b)}`;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function has(v) {
    return v !== null && v !== undefined && String(v).trim() !== '' && String(v).trim() !== 'null';
  }
  function nn(v) { return has(v) ? String(v).trim() : ''; }

  /* ---------------------------------------------------------------- 归一化 */
  function normalize(raw) {
    const j = { ...raw };
    j.kind = nn(j.orgType) || kindFromTitle(j.title);
    let rg = nn(j.region);
    if (!rg) rg = regionFromTitle(j.title) || '甘肃省';
    if (/^(甘肃省|甘肃|全省)$/.test(rg)) rg = '甘肃省';
    else rg = rg.replace(/省$/, '');
    j.region = rg;
    j.headcount = Number(j.headcount) || null;
    j.signupStart = nn(j.signupStart); j.signupEnd = nn(j.signupEnd);
    j.examDate = nn(j.examDate);
    j.conditions = j.conditions || {};
    j.notes = Array.isArray(j.notes) ? j.notes.filter(has) : [];
    j.positions = Array.isArray(j.positions) && j.positions.length ? j.positions : null;
    j.publishedAt = nn(j.publishedAt);
    j.status = statusOf(j);
    const sheetText = (j.files || [])
      .filter(f => f.sheet && Array.isArray(f.sheet.rows))
      .map(f => f.sheet.rows.slice(0, 400).map(r => r.join(' ')).join(' '))
      .join(' ');
    j.search = [
      j.title, j.employer, j.region, j.orgType, j.level, j.conditions.education,
      j.conditions.major, j.conditions.age, j.examSubjects, j.signupMethod,
      (j.positions || []).map(p => `${p.name || ''} ${p.major || ''} ${p.note || ''}`).join(' '),
      j.positionsNote, (j.tags || []).join(' '), sheetText
    ].filter(Boolean).join(' ').toLowerCase();
    j.titleLower = String(j.title || '').toLowerCase();
    return j;
  }
  function kindFromTitle(t = '') {
    if (/集团|公司|电力|铁路|银行|钢|煤|油田|石化|移动|联通|电信|烟草|控股/.test(t)) return '国有企业';
    if (/事业单位|招聘工作人员|医院|学校|学院|中心|局$/.test(t)) return '事业单位';
    return '事业单位';
  }
  function regionFromTitle(t = '') {
    const cities = ['兰州', '天水', '白银', '金昌', '嘉峪关', '酒泉', '张掖', '武威', '定西', '平凉', '庆阳', '陇南', '临夏', '甘南'];
    const hit = cities.find(c => t.includes(c));
    if (hit) return /州$|临夏|甘南/.test(hit) ? hit + '州' : hit + '市';
    if (/甘肃省|省直|省委|省属/.test(t)) return '省直';
    return '';
  }
  const REGION_RANK = (r) => (r === '甘肃省' ? 0 : /州$/.test(r) || /市$/.test(r) ? 1 : 2);

  function statusOf(j) {
    const s = parseDate(j.signupStart), e = parseDate(j.signupEnd);
    if (!s && !e) return null;
    if (e && startOfDay(e) < TODAY) return { k: 'over', label: '已截止' };
    if (s && startOfDay(s) > TODAY) {
      const days = Math.ceil((startOfDay(s) - TODAY) / 864e5);
      return { k: 'wait', label: days <= 7 ? `${days} 天后开始报名` : '未开始', wait: days };
    }
    if (e) {
      const left = Math.ceil((startOfDay(e) - TODAY) / 864e5);
      if (left <= 0) return { k: 'soon', label: '今天截止', left: 0, urgent: true, blink: true };
      if (left <= 3) return { k: 'soon', label: `还剩 ${left} 天`, left, urgent: true, blink: left <= 1 };
      return { k: 'open', label: `报名中 · 剩 ${left} 天`, left };
    }
    return { k: 'open', label: '报名中' };
  }

  /* ---------------------------------------------------------------- 状态 */
  const state = { q: '', kind: '', region: '', sort: 'recent', favOnly: false, sheetOnly: false };
  const FAVS = new Set(JSON.parse(localStorage.getItem('lyzk.favs') || '[]'));

  /* ---------------------------------------------------------------- 统计 */
  const setStat = (k, v) => { const el = $(`[data-stat="${k}"]`); if (el) el.textContent = v; };

  function updateStats() {
    const totalPeople = JOBS.reduce((a, j) => a + (j.headcount || 0), 0);
    const openCount = JOBS.filter(j => j.status && (j.status.k === 'open' || j.status.k === 'soon')).length;
    const sheetCount = JOBS.filter(j => (j.files || []).some(f => f.sheet)).length;
    setStat('total', JOBS.length);
    setStat('people', totalPeople ? totalPeople.toLocaleString('zh-CN') + '+' : '—');
    setStat('open', openCount);
    setStat('kinds', sheetCount);
    $('#footCount').textContent = JOBS.length;
    const built = (window.META && window.META.builtAt) || '';
    if (built) $('#builtAt').textContent = `数据抓取于 ${built}`;
  }

  /* ---------------------------------------------------------------- 筛选条 */
  const ORDER = ['事业单位', '国有企业', '党政机关', '基层项目', '其他'];
  const typeChips = $('#typeChips');

  function buildFilters() {
    const kinds = [...new Set(JOBS.map(j => j.kind).filter(Boolean))];
    const kindList = kinds.sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);
    const sheetCount = JOBS.filter(j => (j.files || []).some(f => f.sheet)).length;
    typeChips.innerHTML = [{ k: '', l: '全部', n: JOBS.length }]
      .concat(kindList.map(k => ({ k, l: k, n: JOBS.filter(j => j.kind === k).length })))
      .map(c => `<button class="chip" type="button" data-kind="${esc(c.k)}" aria-pressed="${c.k === state.kind}">${esc(c.l)}<span class="n">${c.n}</span></button>`)
      .join('');
    typeChips.innerHTML += `<button class="chip" type="button" data-sheet="1" aria-pressed="${state.sheetOnly}" title="只显示可在线查看岗位表的公告">有岗位表<span class="n">${sheetCount}</span></button>`;

    const regions = [...new Set(JOBS.map(j => j.region).filter(Boolean))];
    const regionOrder = (r) => (r === '甘肃省' ? 0 : 1);
    regions.sort((a, b) => regionOrder(a) - regionOrder(b) || a.localeCompare(b, 'zh'));
    const sel = $('#regionSel');
    sel.innerHTML = `<option value="">全部地区</option>` +
      regions.map(r => `<option value="${esc(r)}"${r === state.region ? ' selected' : ''}>${esc(r)}（${JOBS.filter(j => j.region === r).length}）</option>`).join('');
  }

  typeChips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.sheet) {
      state.sheetOnly = !state.sheetOnly;
      b.setAttribute('aria-pressed', String(state.sheetOnly));
    } else {
      state.kind = b.dataset.kind;
      $$('.chip', typeChips).forEach(x => { if (!x.dataset.sheet) x.setAttribute('aria-pressed', String(x.dataset.kind === b.dataset.kind)); });
    }
    render();
  });
  $('#regionSel').addEventListener('change', e => { state.region = e.target.value; render(); });
  $('#sortSel').addEventListener('change', e => { state.sort = e.target.value; render(); });

  /* ---------------------------------------------------------------- 搜索 */
  const qInput = $('#q'), qClear = $('#qClear');
  let tId;
  qInput.addEventListener('input', () => {
    qClear.hidden = !qInput.value;
    clearTimeout(tId);
    tId = setTimeout(() => { state.q = qInput.value.trim().toLowerCase(); render(); }, 90);
  });
  qClear.addEventListener('click', () => { qInput.value = ''; qClear.hidden = true; state.q = ''; render(); qInput.focus(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== qInput && !/input|select|textarea/i.test(document.activeElement.tagName)) {
      e.preventDefault(); qInput.focus(); qInput.select();
    }
    if (e.key === 'Escape') {
      if ($('#sheet').hidden === false) closeSheet();
      else if (document.activeElement === qInput) qInput.blur();
    }
  });

  $('#favBtn').addEventListener('click', (e) => {
    state.favOnly = !state.favOnly;
    e.currentTarget.setAttribute('aria-pressed', String(state.favOnly));
    render();
  });

  $('#resetBtn').addEventListener('click', resetAll);
  $('#emptyReset').addEventListener('click', resetAll);
  function resetAll() {
    state.q = ''; state.kind = ''; state.region = ''; state.sort = 'recent'; state.favOnly = false; state.sheetOnly = false;
    $$('[data-sheet]', typeChips).forEach(x => x.setAttribute('aria-pressed', 'false'));
    qInput.value = ''; qClear.hidden = true;
    $('#regionSel').value = ''; $('#sortSel').value = 'recent';
    $('#favBtn').setAttribute('aria-pressed', 'false');
    $$('.chip', typeChips).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.kind === '')));
    render();
  }

  /* ---------------------------------------------------------------- 渲染列表 */
  const listEl = $('#list'), emptyEl = $('#empty'), countEl = $('#resultCount');

  function filtered() {
    let arr = JOBS.slice();
    if (state.kind) arr = arr.filter(j => j.kind === state.kind);
    if (state.region) arr = arr.filter(j => j.region === state.region);
    if (state.favOnly) arr = arr.filter(j => FAVS.has(j.id));
    if (state.sheetOnly) arr = arr.filter(j => (j.files || []).some(f => f.sheet));
    if (state.q) {
      const qs = state.q.split(/\s+/).filter(Boolean);
      arr = arr.filter(j => qs.every(q => j.search.includes(q)));
    }
    const rank = { soon: 0, open: 1, wait: 2, over: 3 };
    if (state.q) {
      const qs = state.q.split(/\s+/).filter(Boolean);
      const hit = (j) => qs.every(q => j.titleLower.includes(q)) ? 0 : 1;
      arr.sort((a, b) => hit(a) - hit(b));
      return arr;
    }
    arr.sort((a, b) => {
      if (state.sort === 'people') return (b.headcount || 0) - (a.headcount || 0);
      if (state.sort === 'deadline') {
        const ea = parseDate(a.signupEnd), eb = parseDate(b.signupEnd);
        if (!ea && !eb) return 0;
        if (!ea) return 1; if (!eb) return -1;
        return ea - eb;
      }
      const sa = a.status ? rank[a.status.k] : 4, sb = b.status ? rank[b.status.k] : 4;
      if (sa !== sb) return sa - sb;
      const ra = REGION_RANK(a.region), rb = REGION_RANK(b.region);
      if (ra !== rb) return ra - rb;   // 甘肃省（省直）优先
      return (parseDate(b.publishedAt) || 0) - (parseDate(a.publishedAt) || 0);
    });
    return arr;
  }

  function render() {
    const arr = filtered();
    const urgent = arr.filter(j => j.status && j.status.k === 'soon');
    countEl.innerHTML = `<b>${arr.length}</b> 条公告` +
      (state.q ? ` · 关键词「${esc(state.q)}」` : '') +
      (arr.reduce((a, j) => a + (j.headcount || 0), 0) ? ` · 合计 ${arr.reduce((a, j) => a + (j.headcount || 0), 0).toLocaleString('zh-CN')}+ 人` : '');
    $('#resetBtn').hidden = !(state.q || state.kind || state.region || state.favOnly || state.sheetOnly);
    listEl.innerHTML = arr.map(cardHTML).join('');
    emptyEl.hidden = arr.length > 0;
    listEl.hidden = arr.length === 0;
    renderRails(arr);
  }

  function cardHTML(j) {
    const st = j.status;
    const times = [];
    const rng = shortRange(j.signupStart, j.signupEnd);
    if (rng) times.push(`<div class="row"><span class="k">报名</span><span class="v ${st && st.k === 'soon' ? 'hl' : ''}">${esc(rng)}</span></div>`);
    if (j.signupMethod) {
      const extra = nn(j.signupDetail);
      const tail = extra && extra.length <= 22 ? ` · ${extra}` : '';
      times.push(`<div class="row"><span class="k">方式</span><span class="v" title="${esc(shortMethod(j.signupMethod) + (extra ? ' · ' + extra : ''))}">${esc(shortMethod(j.signupMethod) + tail)}</span></div>`);
    }
    if (j.examDate) times.push(`<div class="row"><span class="k">考试</span><span class="v">${esc(fmtExam(j.examDate))}</span></div>`);

    const tags = [];
    if ((j.files || []).some(f => f.sheet)) tags.push('__sheet__');
    if (j.conditions.education) tags.push(j.conditions.education);
    if (j.conditions.age) tags.push(ageTag(j.conditions.age));
    if (j.level) tags.push(j.level);
    if (!tags.length && j.examSubjects) tags.push(j.examSubjects);

    return `<article class="card" data-kind="${esc(j.kind)}" data-id="${esc(j.id)}" data-urgent="${st && st.urgent ? 1 : 0}" tabindex="0" role="button" aria-label="${esc(j.title)}">
      <button class="fav" type="button" data-fav="${esc(j.id)}" aria-pressed="${FAVS.has(j.id)}" aria-label="收藏">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17.3 6.2 21l1.5-6.6L2.5 9.8l6.8-.6L12 3l2.7 6.2 6.8.6-5.2 4.6L17.8 21z"/></svg>
      </button>
      <div class="card-top">
        <span class="badge">${esc(j.kind)}</span>
        ${j.region ? `<span class="region">${esc(j.region)}</span>` : ''}
        ${st ? `<span class="pill ${st.urgent ? 'urgent' : ''} ${st.blink ? 'blink' : ''}" data-s="${st.k}">${esc(st.label)}</span>` : ''}
      </div>
      <h3 class="card-title">${esc(cleanTitle(j.title))}</h3>
      ${j.employer ? `<p class="card-org">${esc(j.employer)}</p>` : ''}
      ${times.length ? `<div class="card-times">${times.join('')}</div>` : ''}
      ${tags.length ? `<div class="card-tags">${tags.slice(0, 3).map(t => t === '__sheet__'
        ? '<span class="tag sheet-tag">含岗位表</span>' : `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="card-foot">
        ${j.headcount ? `<span class="hcount">招聘 <b>${j.headcount}</b> 人</span>` : ''}
        <span class="card-cta">看详情
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>
        </span>
      </div>
    </article>`;
  }
  function methodHTML(j) {
    const m = shortMethod(j.signupMethod);
    const d = nn(j.signupDetail);
    if (!d) return m;
    if (/^https?:/.test(j.signupUrl || '') && d === hostOf(j.signupUrl)) {
      return `${esc(m)} · <a href="${esc(j.signupUrl)}" target="_blank" rel="noopener noreferrer">${esc(d)}</a>`;
    }
    if (/@/.test(d) && !/\s/.test(d)) {
      return `${esc(m)} · <a href="mailto:${esc(d)}">${esc(d)}</a>`;
    }
    return `${esc(m)} · ${esc(d)}`;
  }
  function shortMethod(m) {
    const t = String(m || '').trim();
    if (t.length <= 10) return t;
    if (/网上|网络|在线/.test(t)) return '网上报名';
    if (/现场/.test(t)) return '现场报名';
    if (/邮箱|邮件/.test(t)) return '邮箱报名';
    return t.slice(0, 10) + '…';
  }
  function cleanTitle(t) { return String(t).replace(/^(\d{4}年)?/, m => m); }
  function ageTag(a) {
    const m = String(a).match(/(\d{2})\s*周?岁(?:以下|及以下)/);
    if (m) return `${m[1]} 岁以下`;
    const m2 = String(a).match(/(\d{2})\s*[-—至]\s*(\d{2})\s*周?岁/);
    if (m2) return `${m2[1]}–${m2[2]} 岁`;
    return '有年龄要求';
  }

  listEl.addEventListener('click', (e) => {
    const fav = e.target.closest('[data-fav]');
    if (fav) { e.stopPropagation(); toggleFav(fav.dataset.fav, fav); return; }
    const card = e.target.closest('.card');
    if (card) openSheet(card.dataset.id);
  });
  listEl.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('card')) { e.preventDefault(); openSheet(e.target.dataset.id); }
  });

  function toggleFav(id, btn) {
    if (FAVS.has(id)) FAVS.delete(id); else FAVS.add(id);
    localStorage.setItem('lyzk.favs', JSON.stringify([...FAVS]));
    if (btn) btn.setAttribute('aria-pressed', String(FAVS.has(id)));
    if (state.favOnly) render();
  }

  /* ---------------------------------------------------------------- 报名中 / 即将报名 */
  const railOpen = $('#railOpen'), railWait = $('#railWait'), railSoon = $('#railSoon');
  const railOpenTrack = $('#railOpenTrack'), railWaitTrack = $('#railWaitTrack'), railSoonTrack = $('#railSoonTrack');

  function railCardHTML(j) {
    const rng = shortRange(j.signupStart, j.signupEnd);
    return `<article class="railcard" data-id="${esc(j.id)}" tabindex="0" role="button">
      <div class="railcard-top">
        ${j.region ? `<span class="railregion">${esc(j.region)}</span>` : ''}
        <span class="railkind">${esc(j.kind)}</span>
        ${j.status ? `<span class="pill ${j.status.urgent ? 'urgent' : ''} ${j.status.blink ? 'blink' : ''}" data-s="${j.status.k}">${esc(j.status.label)}</span>` : ''}
      </div>
      <h3 class="railcard-title">${esc(j.title)}</h3>
      ${rng || j.headcount ? `<div class="railcard-foot">
        ${rng ? `<span class="rtime">${esc(rng)}</span>` : ''}
        ${j.headcount ? `<span class="rnum">${j.headcount} 人</span>` : ''}
      </div>` : ''}
    </article>`;
  }

  function renderRails(arr) {
    const soonList = arr.filter(j => j.status && j.status.k === 'soon')
      .sort((a, b) => (a.status.left ?? 99) - (b.status.left ?? 99)).slice(0, 14);
    if (railSoon) {
      railSoon.hidden = soonList.length === 0;
      if (soonList.length) {
        railSoonTrack.innerHTML = soonList.map(railCardHTML).join('');
        $('#railSoonCount').textContent = soonList.length + ' 条 · 3 天内截止';
      }
    }
    const openList = arr.filter(j => j.status && j.status.k === 'open')
      .sort((a, b) => (parseDate(a.signupEnd) || 9e15) - (parseDate(b.signupEnd) || 9e15))
      .slice(0, 14);
    const waitList = arr.filter(j => j.status && j.status.k === 'wait')
      .sort((a, b) => (parseDate(a.signupStart) || 9e15) - (parseDate(b.signupStart) || 9e15))
      .slice(0, 14);
    railOpen.hidden = openList.length === 0;
    railWait.hidden = waitList.length === 0;
    if (openList.length) {
      railOpenTrack.innerHTML = openList.map(railCardHTML).join('');
      $('#railOpenCount').textContent = openList.length + ' 条';
    }
    if (waitList.length) {
      railWaitTrack.innerHTML = waitList.map(railCardHTML).join('');
      $('#railWaitCount').textContent = waitList.length + ' 条';
    }
  }

  function railClick(e) {
    const card = e.target.closest('.railcard');
    if (card) openSheet(card.dataset.id);
  }
  ['#rails'].forEach(sel => {
    const el = $(sel);
    if (el) {
      el.addEventListener('click', railClick);
      el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('railcard')) {
          e.preventDefault(); openSheet(e.target.dataset.id);
        }
      });
    }
  });

  /* ---------------------------------------------------------------- 详情 */
  const sheet = $('#sheet'), scrim = $('#scrim');
  let lastFocus = null;

  function openSheet(id) {
    const j = JOBS.find(x => x.id === id); if (!j) return;
    lastFocus = document.activeElement;
    $('#sheetTags').innerHTML =
      (j.region ? `<span class="tag tag-region">${esc(j.region)}</span>` : '') +
      `<span class="badge" style="background:var(--brand-soft);color:var(--brand-deep)">${esc(j.kind)}</span>` +
      (j.level ? `<span class="tag">${esc(j.level)}</span>` : '') +
      (j.status ? `<span class="pill" data-s="${j.status.k}" style="margin-left:0">${esc(j.status.label)}</span>` : '');
    $('#sheetTitle').textContent = j.title;
    const sub = [j.employer, j.headcount ? `招聘 ${j.headcount} 人` : '', j.publishedAt ? `发布于 ${fmt(j.publishedAt)}` : ''].filter(Boolean);
    $('#sheetSub').textContent = sub.join(' · ');
    $('#sheetBody').innerHTML = detailHTML(j);
    $('#sheetFoot').innerHTML = footHTML(j);

    scrim.hidden = false; sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => { scrim.dataset.on = '1'; sheet.dataset.on = '1'; });
    $('#sheetBody').scrollTop = 0;
    sheet.querySelector('.sheet-close').focus({ preventScroll: true });
    history.replaceState(null, '', '#' + encodeURIComponent(j.id));
  }

  function closeSheet() {
    scrim.dataset.on = '0'; sheet.dataset.on = '0';
    document.body.style.overflow = '';
    setTimeout(() => { scrim.hidden = true; sheet.hidden = true; }, 300);
    history.replaceState(null, '', location.pathname + location.search);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  $('#sheetClose').addEventListener('click', closeSheet);
  scrim.addEventListener('click', closeSheet);

  /* 下滑关闭（手机抽屉） */
  (() => {
    let y0 = null, dy = 0;
    const head = $('.sheet-head');
    [head, $('#sheetHandle')].forEach(el => {
      el.addEventListener('touchstart', e => { if (window.innerWidth >= 900) return; y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; }, { passive: true });
      el.addEventListener('touchmove', e => {
        if (y0 === null) return;
        dy = Math.max(0, e.touches[0].clientY - y0);
        sheet.style.transform = `translateY(${dy}px)`;
      }, { passive: true });
      el.addEventListener('touchend', () => {
        if (y0 === null) return;
        sheet.style.transition = ''; sheet.style.transform = '';
        if (dy > 90) closeSheet();
        y0 = null;
      });
    });
  })();

  function detailHTML(j) {
    const out = [];

    /* 基本信息 */
    const kv = [];
    if (j.employer) kv.push(['招聘单位', j.employer]);
    if (j.headcount) kv.push(['招聘人数', `${j.headcount} 人`]);
    if (j.signupMethod) kv.push(['报名方式', methodHTML(j)]);
    if (j.examSubjects) kv.push(['考试科目', j.examSubjects]);
    if (j.examFee) kv.push(['报名费用', j.examFee]);
    if (j.contact) kv.push(['咨询电话', j.contact]);
    if (kv.length) out.push(block('基本信息', `<dl class="kv">${kv.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd class="${/电话|人数/.test(k) ? 'mono' : ''}">${String(v).includes('<') ? v : esc(v)}</dd></div>`).join('')}</dl>`));

    /* 时间轴 */
    const tl = [];
    if (j.signupStart) tl.push(['报名开始', fmt(j.signupStart, true), parseDate(j.signupStart) < TODAY]);
    if (j.signupEnd) tl.push(['报名截止', fmt(j.signupEnd, true), parseDate(j.signupEnd) < TODAY]);
    if (j.examDate) tl.push(['考试 / 笔试', fmtExam(j.examDate), false]);
    if (tl.length) out.push(block('时间安排', `<ul class="timeline">${tl.map(([l, v, past]) => `<li data-past="${past ? 1 : 0}"><div class="t-label">${esc(l)}</div><div class="t-val">${esc(v)}</div></li>`).join('')}</ul>`));

    /* 招聘条件（结构化） */
    const cd = j.conditions || {};
    const items = [['学历', cd.education], ['学位', cd.degree], ['年龄', cd.age], ['专业', cd.major],
                   ['户籍', cd.household], ['政治面貌', cd.politicalStatus], ['工作经历', cd.workExperience]]
                  .filter(([, v]) => has(v));
    const other = (cd.other || []).filter(has);
    if (items.length || other.length) {
      let h = '';
      if (items.length) h += `<dl class="condgrid">${items.map(([k, v]) => `<div class="conditem"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
      if (other.length) h += `<ul class="cond" style="margin-top:10px">${other.map(o => `<li>${esc(o)}</li>`).join('')}</ul>`;
      out.push(block('招聘条件', h));
    }

    /* 条件原文 */
    if (has(j.conditionText)) {
      const lines = String(j.conditionText).split(/\n+/).map(s => s.trim()).filter(Boolean);
      out.push(block('报考条件原文', `<ul class="cond">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`));
    }

    /* 招聘岗位：站内岗位表 + 附件 */
    const files = Array.isArray(j.files) ? j.files : [];
    const sheetFiles = files.filter(f => f.sheet && Array.isArray(f.sheet.rows) && f.sheet.rows.length);
    const otherFiles = files.filter(f => !(f.sheet && Array.isArray(f.sheet.rows) && f.sheet.rows.length));
    let posHtml = '';
    if (sheetFiles.length) posHtml += sheetFiles.map((f, i) => sheetBlock(f, i)).join('');
    if (j.positions && j.positions.length) {
      const rows = j.positions.map(p => `<tr>
          <td>${esc(p.name || '—')}</td>
          <td class="num">${p.count ? esc(p.count) : '—'}</td>
          ${j.positions.some(x => has(x.education)) ? `<td>${esc(p.education || '—')}</td>` : ''}
          ${j.positions.some(x => has(x.major)) ? `<td>${esc(p.major || '—')}</td>` : ''}
        </tr>`).join('');
      const th = ['岗位', '人数',
        j.positions.some(x => has(x.education)) ? '学历' : '',
        j.positions.some(x => has(x.major)) ? '专业' : ''].filter(Boolean).map(x => `<th>${x}</th>`).join('');
      posHtml += `<div class="tablewrap"><table class="pos"><thead><tr>${th}</tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    if (otherFiles.length) posHtml += fileListHTML(otherFiles);
    if (!posHtml && (has(j.positionsNote) || has(j.attachment))) {
      posHtml = `<div class="note">${esc(j.positionsNote || '岗位信息见公告原文附件。')}</div>`;
    }
    if (posHtml) {
      const label = sheetFiles.length ? `${sheetFiles.length} 份岗位表` : (j.positions ? `${j.positions.length} 个岗位` : '');
      out.push(block('招聘岗位与岗位表' + (label ? `<span class="muted">（${esc(label)}）</span>` : ''), posHtml));
    }

    /* 链接 */
    const links = [];
    if (has(j.officialUrl)) links.push(['↗', '原公告', j.officialSite || hostOf(j.officialUrl), j.officialUrl]);
    if (has(j.signupUrl)) links.push(['✎', '报名入口', hostOf(j.signupUrl), j.signupUrl]);
    if (has(j.attachment) && /^https?:/.test(j.attachment)) links.push(['⤓', '岗位表 / 附件', hostOf(j.attachment), j.attachment]);
    if (has(j.docUrl)) links.push(['❐', '转载页（本站信息来源）', hostOf(j.docUrl), j.docUrl]);
    if (links.length) {
      out.push(block('官方入口', `<div class="linklist">${links.map(([ico, t, s, u]) =>
        `<a class="linkitem" href="${esc(u)}" target="_blank" rel="noopener noreferrer">
           <span class="li-ico">${ico}</span>
           <span class="li-txt"><b>${esc(t)}</b><small>${esc(s)}</small></span>
           <span class="li-arrow">↗</span>
         </a>`).join('')}</div>`));
    }

    /* 其他要点 */
    if (j.notes.length || has(j.attachment) && !/^https?:/.test(j.attachment) || has(j.source)) {
      let h = '';
      if (has(j.attachment) && !/^https?:/.test(j.attachment)) h += `<div class="linkitem" style="cursor:default"><span class="li-ico">⤓</span><span class="li-txt"><b>附件：${esc(j.attachment)}</b><small>请在原公告页下载</small></span></div>`;
      if (j.notes.length) h += `<ul class="cond" style="margin-top:${h ? 10 : 0}px">${j.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`;
      if (has(j.source)) h += `<p class="muted" style="margin-top:10px">信息来源：${esc(j.source)}</p>`;
      out.push(block('其他说明', h, 'warm'));
    }

    return out.join('');
  }

  function fmtSize(n) {
    if (!n) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }
  const KIND_LABEL = { xlsx: 'Excel', xls: 'Excel', doc: 'Word', docx: 'Word', pdf: 'PDF', zip: '压缩包' };

  const SHEET_CACHE = new Map();
  let sheetSeq = 0;

  function sheetBlock(f, idx) {
    const sh = f.sheet || {};
    const header = Array.isArray(sh.header) ? sh.header.slice() : [];
    const rows = Array.isArray(sh.rows) ? sh.rows : [];
    const cols = header.map((h, i) => i).filter(i => has(header[i]) || rows.some(r => has(r[i])));
    const use = cols.length ? cols : header.map((_, i) => i);
    const compact = window.innerWidth < 660 || use.length > 5;
    const LIMIT = compact ? 5 : 8;
    const key = 'sh' + (++sheetSeq);
    const cache = { rows, use, header, compact };
    SHEET_CACHE.set(key, cache);
    const meta = [sh.total ? `合计 ${sh.total} 人` : '', `${rows.length} 行`, sh.name ? `工作表「${sh.name}」` : ''].filter(Boolean).join(' · ');
    return `<div class="sheetblock">
      <div class="sheetblock-head">
        <div class="sheetblock-title">${esc(f.name || '岗位表')}</div>
        <div class="sheetblock-meta">${esc(meta)}</div>
      </div>
      <div class="sheetbody" data-key="${key}">${posBody(cache, rows.slice(0, LIMIT))}</div>
      <div class="sheetblock-foot">
        ${rows.length > LIMIT ? `<button class="btn btn-line btn-xs" type="button" data-expand="1" data-key="${key}" data-limit="${LIMIT}">展开全部 ${rows.length} 行</button>` : ''}
        <a class="btn btn-line btn-xs" href="${esc(f.href)}" target="_blank" rel="noopener">打开原件</a>
        <a class="btn btn-line btn-xs" href="${esc(f.href)}" download>下载</a>
      </div>
    </div>`;
  }

  function colIndex(cache, re) {
    return cache.header.findIndex((h, i) => cache.use.includes(i) && re.test(h || ''));
  }

  function posBody(cache, list) {
    const { use, header, compact } = cache;
    if (compact) {
      const hName = colIndex(cache, /(具体)?岗位名称|岗位$|职位名称/);
      const hCount = colIndex(cache, /招聘\s*人数|人数|需求人数/);
      return `<div class="poscards">${list.map((r, i) => {
        const pairs = use.filter(ci => has(r[ci])).map(ci => [header[ci] || '', r[ci]]);
        const name = hName >= 0 && has(r[hName]) ? r[hName] : (pairs[0] ? pairs[0][1] : '');
        const count = hCount >= 0 && has(r[hCount]) ? r[hCount] : '';
        const rest = pairs.filter(([k, v], i) => v !== name && !(hCount >= 0 && String(k).includes((header[hCount] || '').trim())));
        return `<article class="poscard">
          <div class="poscard-top"><h4>${esc(name || '岗位')}</h4>${count ? `<span class="cnt">${esc(count)} 人</span>` : ''}</div>
          <dl>${rest.slice(0, 10).map(([k, v]) => `<div><dt>${esc(String(k).slice(0, 8) || '—')}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        </article>`;
      }).join('')}</div>`;
    }
    const wide = Math.max(420, use.length * 92);
    return `<div class="tablewrap"><table class="pos" style="min-width:${wide}px">
      <thead><tr>${use.map(i => `<th>${esc(header[i] || '')}</th>`).join('')}</tr></thead>
      <tbody>${list.map(r => `<tr>${use.map(i => `<td>${esc(r[i] || '')}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  }

  function fileListHTML(files) {
    return `<div class="linklist">${files.map(f => `<div class="linkitem" style="cursor:default">
        <span class="li-ico">${(KIND_LABEL[f.kind] || '文件').slice(0, 2)}</span>
        <span class="li-txt"><b>${esc(f.name || '附件')}</b><small>${esc(KIND_LABEL[f.kind] || '附件')}${f.size ? ' · ' + fmtSize(f.size) : ''}</small></span>
        <a class="btn btn-line btn-xs" href="${esc(f.href)}" target="_blank" rel="noopener">打开</a>
        <a class="btn btn-line btn-xs" href="${esc(f.href)}" download>下载</a>
      </div>`).join('')}</div>`;
  }

  function block(title, html, tone) {
    return `<section class="block"${tone ? ` data-tone="${tone}"` : ''}><h3 class="block-title">${title}</h3>${html}</section>`;
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return String(u).slice(0, 40); } }

  function footHTML(j) {
    const primary = has(j.officialUrl) ? j.officialUrl : (has(j.docUrl) ? j.docUrl : '');
    const watched = isWatched(j);
    return `
      <button class="btn ${watched ? 'btn-primary' : 'btn-line'}" type="button" id="watchJobBtn">${watched ? '已关注' : '关注单位'}</button>
      <button class="btn btn-line" type="button" id="copyBtn">复制要点</button>
      ${primary ? `<a class="btn btn-primary" href="${esc(primary)}" target="_blank" rel="noopener noreferrer">打开原公告</a>` : ''}`;
  }
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('#copyBtn')) return;
    const j = JOBS.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
    if (!j) return;
    const lines = [j.title, j.employer || '', j.headcount ? `招聘 ${j.headcount} 人` : '',
      j.signupStart || j.signupEnd ? `报名：${j.signupStart || '—'} 至 ${j.signupEnd || '—'}` : '',
      j.examDate ? `考试：${j.examDate}` : '',
      j.conditions.education ? `学历：${j.conditions.education}` : '',
      j.conditions.age ? `年龄：${j.conditions.age}` : '',
      j.officialUrl || j.docUrl || ''].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      const b = $('#copyBtn'); const t = b.textContent; b.textContent = '已复制 ✓';
      setTimeout(() => (b.textContent = t), 1400);
    } catch {
      const ta = document.createElement('textarea'); ta.value = lines; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy'); ta.remove();
    }
  });

  /* 岗位表展开/收起 */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-expand]');
    if (!btn) return;
    const cached = SHEET_CACHE.get(btn.dataset.key);
    if (!cached) return;
    const body = btn.closest('.sheetblock').querySelector('.sheetbody');
    const opened = btn.dataset.open === '1';
    const LIMIT = +btn.dataset.limit || 8;
    body.innerHTML = posBody(cached, opened ? cached.rows.slice(0, LIMIT) : cached.rows);
    btn.dataset.open = opened ? '0' : '1';
    btn.textContent = opened ? `展开全部 ${cached.rows.length} 行` : '收起';
  });


  /* ---------------------------------------------------------------- 关注提醒 */
  const WKEY = 'lyzk.watch', SKEY = 'lyzk.seen';
  let WATCH;
  let SEEN;
  try { WATCH = JSON.parse(localStorage.getItem(WKEY) || '[]'); } catch { WATCH = []; }
  try { SEEN = new Set(JSON.parse(localStorage.getItem(SKEY) || '[]')); } catch { SEEN = new Set(); }
  if (!Array.isArray(WATCH)) WATCH = [];

  const saveWatch = () => localStorage.setItem(WKEY, JSON.stringify(WATCH));
  const saveSeen = () => localStorage.setItem(SKEY, JSON.stringify([...SEEN]));
  const watchName = (w) => (typeof w === 'string' ? w : (w && w.name) || '').trim();

  function matchesWatch(j, w) {
    const name = watchName(w);
    if (!name) return false;
    const hay = [j.employer, j.title, j.region, j.kind, (j.positionsNote || '')].filter(Boolean).join(' ');
    return hay.includes(name);
  }

  function alerts() {
    return JOBS.filter(j => !SEEN.has(j.id) && WATCH.some(w => matchesWatch(j, w)))
      .sort((a, b) => (parseDate(b.publishedAt) || 0) - (parseDate(a.publishedAt) || 0));
  }

  function updateBell() {
    const list = alerts();
    const badge = $('#bellBadge');
    if (badge) { badge.hidden = list.length === 0; badge.textContent = list.length > 99 ? '99+' : list.length; }
    const bell = $('#bellBtn');
    if (bell) bell.classList.toggle('has-alert', list.length > 0);
    renderStrip(list);
    return list;
  }

  function renderStrip(list) {
    const strip = $('#alertStrip');
    if (!strip) return;
    if (!list.length || localStorage.getItem('lyzk.stripOff') === '1') { strip.hidden = true; return; }
    const names = [...new Set(list.flatMap(j => WATCH.filter(w => matchesWatch(j, w)).map(watchName)))].slice(0, 2);
    $('#alertText').innerHTML = `你关注的 <b>${esc(names.join('、') || '单位')}</b> 有 <b>${list.length}</b> 条新公告：${esc(list[0].title.slice(0, 26))}…`;
    strip.hidden = false;
  }

  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    requestAnimationFrame(() => t.classList.add('on'));
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.classList.remove('on'); setTimeout(() => (t.hidden = true), 300); }, 2600);
  }

  function pushNotify(list) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const key = 'lyzk.notified';
    const last = localStorage.getItem(key) || '';
    const today = new Date().toISOString().slice(0, 10);
    if (last === today) return;                       // 每天最多提醒一次
    list.slice(0, 3).forEach(j => {
      try { new Notification('陇原招考 · 新公告', { body: j.title.slice(0, 60), tag: j.id }); } catch (e) {}
    });
    if (list.length) localStorage.setItem(key, today);
  }

  function addWatch(name, kind) {
    name = String(name || '').trim();
    if (!name) return;
    if (!WATCH.some(w => watchName(w) === name)) {
      WATCH.push({ name, kind: kind || '', ts: Date.now() });
      saveWatch();
      toast(`已关注「${name}」，一发公告就提醒你`);
    } else {
      toast(`「${name}」已在关注列表里`);
    }
    updateBell(); renderWatch();
  }

  function removeWatch(name) {
    WATCH = WATCH.filter(w => watchName(w) !== name);
    saveWatch(); updateBell(); renderWatch();
  }

  /* 关注面板 */
  const wSheet = $('#watchSheet'), wScrim = $('#wScrim');

  function renderWatch() {
    const list = alerts();
    const chips = WATCH.length
      ? WATCH.map(w => `<button class="wchip" type="button" data-rm="${esc(watchName(w))}">${esc(watchName(w))}<span>✕</span></button>`).join('')
      : `<p class="muted">还没有关注任何单位。可以在公告详情里点「关注」，也可以在下面直接输入单位或关键词。</p>`;

    const items = list.length ? list.map(j => `
      <article class="witem" data-id="${esc(j.id)}">
        <div class="witem-main">
          <h4>${esc(j.title)}</h4>
          <p class="muted">${esc([j.employer, j.region, j.publishedAt ? '发布于 ' + fmt(j.publishedAt) : ''].filter(Boolean).join(' · '))}</p>
        </div>
        <button class="btn btn-line btn-xs" type="button" data-open="${esc(j.id)}">查看</button>
      </article>`).join('')
      : `<p class="muted">暂无新公告。关注后，单位一发公告就会出现在这里${WATCH.length ? '' : '。'}</p>`;

    $('#wBody').innerHTML = `
      <section class="block">
        <h3 class="block-title">我关注的单位 / 关键词<span class="muted">（${WATCH.length}）</span></h3>
        <div class="wchips">${chips}</div>
        <div class="wadd">
          <input id="wInput" type="text" placeholder="如：国网甘肃省电力公司 / 烟草 / 兰州局" aria-label="添加关注">
          <button class="btn btn-primary btn-xs" id="wAdd" type="button">关注</button>
        </div>
        <p class="muted" style="margin-top:8px">小提示：填单位全称或其中几个字都行，比如「金川」「铁路兰州局」「烟草」，匹配到标题或招聘单位就提醒。</p>
      </section>
      <section class="block">
        <h3 class="block-title">新公告提醒<span class="muted">（${list.length}）</span></h3>
        ${items}
        ${list.length ? `<button class="btn btn-ghost" id="wReadAll" type="button" style="margin-top:12px">全部标为已读</button>` : ''}
      </section>
      <section class="block">
        <h3 class="block-title">提醒方式</h3>
        <div class="notebox">
          <p>① 每次打开本站，顶部会提示你关注的单位有没有新公告；</p>
          <p>② 允许系统通知后，新公告会直接推到手机通知栏（每天最多推一次，避免打扰）；</p>
          <p>③ 数据每天自动更新，页面打开时也会自动拉取最新版本。</p>
        </div>
        <button class="btn btn-line" id="wNotify" type="button" style="margin-top:10px">开启系统通知</button>
      </section>`;

    $('#wSub').textContent = WATCH.length
      ? `已关注 ${WATCH.length} 个，${list.length ? list.length + ' 条新公告待查看' : '暂无新公告'}`
      : '关注单位或关键词，一发公告就提醒你';
    $('#wFoot').innerHTML = `<button class="btn btn-line" type="button" id="wCloseBtn">关闭</button>`;
  }

  function openWatch() {
    renderWatch();
    wScrim.hidden = false; wSheet.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => { wScrim.dataset.on = '1'; wSheet.dataset.on = '1'; });
  }
  function closeWatch() {
    wScrim.dataset.on = '0'; wSheet.dataset.on = '0';
    document.body.style.overflow = '';
    setTimeout(() => { wScrim.hidden = true; wSheet.hidden = true; }, 300);
  }

  if ($('#bellBtn')) $('#bellBtn').addEventListener('click', openWatch);
  if (wScrim) wScrim.addEventListener('click', closeWatch);
  if ($('#alertOpen')) $('#alertOpen').addEventListener('click', openWatch);
  if ($('#alertClose')) $('#alertClose').addEventListener('click', () => {
    localStorage.setItem('lyzk.stripOff', '1');
    $('#alertStrip').hidden = true;
  });

  document.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { removeWatch(rm.dataset.rm); return; }
    const op = e.target.closest('[data-open]');
    if (op) { closeWatch(); setTimeout(() => openSheet(op.dataset.open), 260); return; }
    if (e.target.id === 'wAdd') { addWatch($('#wInput').value); return; }
    if (e.target.id === 'wCloseBtn') { closeWatch(); return; }
    if (e.target.id === 'wReadAll') {
      alerts().forEach(j => SEEN.add(j.id));
      saveSeen(); updateBell(); renderWatch(); toast('已全部标为已读');
      return;
    }
    if (e.target.id === 'wNotify') {
      if (!('Notification' in window)) { toast('这个浏览器不支持系统通知'); return; }
      Notification.requestPermission().then(p => {
        toast(p === 'granted' ? '已开启，新公告会推到通知栏' : '未授权通知，仍可在页面里看到提醒');
      });
      return;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wSheet && !wSheet.hidden) closeWatch();
    if (e.key === 'Enter' && document.activeElement && document.activeElement.id === 'wInput') {
      e.preventDefault(); addWatch(document.activeElement.value);
    }
  });

  /* 详情页里的“关注这个单位” */
  function watchTargetOf(j) { return nn(j.employer) || nn(j.title).replace(/^\d{4}年/, '').slice(0, 12); }
  function isWatched(j) {
    const t = watchTargetOf(j);
    return WATCH.some(w => watchName(w) === t || matchesWatch(j, w));
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#watchJobBtn')) return;
    const j = JOBS.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
    if (!j) return;
    const t = watchTargetOf(j);
    if (isWatched(j)) { removeWatch(t); e.target.textContent = '关注单位'; toast('已取消关注'); }
      else { addWatch(t, j.kind); e.target.textContent = '已关注'; }
    refreshWatchBtn();
  });
  function refreshWatchBtn() {
    const btn = $('#watchJobBtn');
    if (!btn) return;
    const j = JOBS.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
    if (!j) return;
    const on = isWatched(j);
    btn.textContent = on ? '已关注' : '关注单位';
    btn.classList.toggle('btn-primary', on);
    btn.classList.toggle('btn-line', !on);
  }

  /* 打开页面时：拉取最新数据（部署到网上后生效） */
  async function refreshData() {
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const res = await fetch('data.js?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const txt = await res.text();
      const m = txt.match(/"builtAt"\s*:\s*"([^"]+)"/);
      const cur = (window.META && window.META.builtAt) || '';
      if (!m || !m[1] || m[1] <= cur) return;
      const fn = new Function(txt + ';return {J:window.JOBS||[],M:window.META||{}};');
      const out = fn();
      if (!Array.isArray(out.J) || !out.J.length) return;
      window.META = out.M;
      JOBS = out.J.map(normalize);
      buildFilters(); updateStats(); render(); updateBell();
      toast(`已更新到最新：${JOBS.length} 条公告`);
    } catch (e) { /* 本地打开或跨域时忽略 */ }
  }

  /* ---------------------------------------------------------------- 主题 */
  const themeBtn = $('#themeBtn');
  const savedTheme = localStorage.getItem('lyzk.theme');
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  themeBtn.addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme
      || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('lyzk.theme', next);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = next === 'dark' ? '#14110e' : '#0f5c66';
  });

  /* ---------------------------------------------------------------- 启动 */
  buildFilters();
  updateStats();
  render();
  const initAlerts = updateBell();
  pushNotify(initAlerts);
  refreshData();
  const deep = decodeURIComponent(location.hash.slice(1));
  if (deep && JOBS.some(j => j.id === deep)) setTimeout(() => openSheet(deep), 120);
})();
