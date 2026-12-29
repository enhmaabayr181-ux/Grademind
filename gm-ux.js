/* Багшийн ухаалаг туслах — хэрэглээний давхарга.
   Нэг бүртгэл — олон хэрэглээ: цэсийг нэг эх сурвалжаас бүтээж, дүн үнэлгээг нэг урсгал болгож,
   сонгосон анги/хичээл/улирлыг модулиудад дамжуулж, алдааг ойлгомжтой монгол хэлээр харуулна.
   Өгөгдөл, эрх, тооцооллын логикт хүрэхгүй. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const C = () => window.GMCore || {};
  const signedIn = () => !!(C().session && C().session());

  /* ───────── 1. Сонгосон анги, хичээл, улирал (бүх модульд) ───────── */
  const CTX_KEY = 'gm-ctx';
  let ctx = {};
  try { ctx = JSON.parse(localStorage.getItem(CTX_KEY) || '{}') || {}; } catch (_) { ctx = {}; }
  const saveCtx = patch => { Object.assign(ctx, patch); try { localStorage.setItem(CTX_KEY, JSON.stringify(ctx)); } catch (_) {} };
  window.GMCtx = { get: () => ({ ...ctx }), set: saveCtx };
  const classLabel = () => { const s = document.querySelector('.mClassSel'); const o = s && s.selectedOptions && s.selectedOptions[0]; return o && o.value ? o.textContent.split(' · ')[0].trim() : ''; };
  const setIfAuto = (el, val) => { if (!el || !val) return; if (!el.value || el.dataset.gmAuto === '1') { el.value = val; el.dataset.gmAuto = '1'; } };
  function fillHeader() { setIfAuto($('className'), classLabel()); setIfAuto($('subject'), ctx.subject); }
  document.addEventListener('input', e => { if (e.target && (e.target.id === 'className' || e.target.id === 'subject')) e.target.dataset.gmAuto = '0'; }, true);
  document.addEventListener('change', e => {
    const t = e.target; if (!t) return;
    if (t.classList && t.classList.contains('mClassSel')) setTimeout(() => { fillHeader(); renderHub(); }, 0);
    if (t.id === 'termSubject' || t.id === 'gmHubSubject' || (t.id === 'subject' && t.value.trim())) saveCtx({ subject: t.value.trim() });
    if (t.id === 'pulseSubject' && t.value) saveCtx({ subject: t.value });
    if (t.id === 'termTerm' || t.id === 'gmHubTerm') saveCtx({ term: t.value });
    if (t.form && t.form.id === 'newExamForm') { if (t.name === 'subject' && t.value.trim()) saveCtx({ subject: t.value.trim() }); if (t.name === 'term') saveCtx({ term: t.value }); }
    if (t.id === 'gmHubSubject' || t.id === 'gmHubTerm') renderHub();
  }, true);
  // Сонголтын жагсаалт ачаалагдмагц хадгалсан хичээлийг нэг удаа сонгоно
  const pending = new Set();
  function applySelect(id) {
    const s = $(id); if (!s || !pending.has(id)) return;
    const want = id === 'termTerm' ? ctx.term : ctx.subject;
    if (!want || s.value === want) { if (s.options.length) pending.delete(id); return; }
    if ([...s.options].some(o => o.value === want)) { pending.delete(id); s.value = want; s.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  ['termSubject', 'pulseSubject'].forEach(id => { const s = $(id); if (s) new MutationObserver(() => { if (id === 'pulseSubject' && [...s.options].some(o => o.value === '')) { pending.delete(id); return; } applySelect(id); }).observe(s, { childList: true }); });
  function applyContext(view) {
    fillHeader();
    if (view === 'term') { pending.add('termSubject'); pending.add('termTerm'); applySelect('termTerm'); applySelect('termSubject'); }
    if (view === 'pulse') {
      // Анги даасан багшид өдрийн ирц үндсэн хэвээр; зөвхөн хичээлийн багшид хадгалсан хичээлийг сонгоно
      const s = $('pulseSubject'); if (!s || ![...s.options].some(o => o.value === '')) { pending.add('pulseSubject'); applySelect('pulseSubject'); }
    }
    if (view === 'exam') {
      const f = $('newExamForm');
      if (f) { if (f.subject && !f.subject.value && ctx.subject) f.subject.value = ctx.subject; if (f.term && ctx.term) f.term.value = ctx.term; }
    }
  }

  /* ───────── 2. Цэс: нэг эх сурвалжаас (gmNavGroups) ───────── */
  const DESC = {
    grades: 'Дүн оруулах, шинжилгээ, сурагч бүрийн дүн, улирлын дүн, тайлан — нэг урсгалаар.',
    modules: ''
  };
  function buildMenu() {
    const root = $('gmMenuGroups'); if (!root || typeof gmNavGroups === 'undefined') return;
    root.querySelectorAll('button[data-go]').forEach(b => { const s = b.querySelector('small'); if (s && !DESC[b.dataset.go]) DESC[b.dataset.go] = s.textContent.trim(); });
    const map = Object.fromEntries(nav.map(x => [x[0], x]));
    root.innerHTML = gmNavGroups.map(([label, keys]) => `<section class="panel gm-menu-section" style="margin-top:14px"><h2>${esc(label)}</h2><div class="grid">${keys.filter(k => map[k] && k !== 'modules' && k !== 'home').map(k => { const [v, i, n] = map[k]; return `<button class="panel mod" data-go="${v}"><b>${i}</b><span><strong>${esc(n)}</strong>${DESC[v] ? `<small style="display:block">${esc(DESC[v])}</small>` : ''}</span></button>`; }).join('')}</div></section>`).join('');
  }

  /* ───────── 3. Дүн үнэлгээний нэгдсэн урсгал ───────── */
  const GRADE_VIEWS = ['grades', 'exam', 'entry', 'analytics', 'students', 'term'];
  const STEPS = [['grades', 'Эхлэл'], ['exam', '1. Дүн оруулах'], ['analytics', '2. Шинжилгээ'], ['students', '3. Сурагч бүрээр'], ['term', '4. Улирлын дүн'], ['report', '5. Тайлан, архив']];
  function currentSource() {
    const n = (typeof records !== 'undefined' && Array.isArray(records)) ? records.length : 0;
    const demo = typeof isDemo !== 'undefined' && isDemo;
    const meta = [($('className') || {}).value, ($('subject') || {}).value, ($('assessment') || {}).value].filter(Boolean).join(' · ');
    return { n, demo, text: demo ? `Жишээ өгөгдөл · ${n} сурагч. Өөрийн дүнгээ оруулбал энд солигдоно.` : `Одоо нээлттэй дүн: ${meta || 'анги, хичээл заагаагүй'} · ${n} сурагч` };
  }
  function flowBar(view) {
    const active = view === 'entry' ? 'exam' : view;
    const src = currentSource();
    return `<nav class="gm-flow" aria-label="Дүн үнэлгээний алхам">${STEPS.map(([k, t]) => `<button type="button" data-gm-step="${k}" class="${k === active ? 'active' : ''}"${k === active ? ' aria-current="step"' : ''}>${t}</button>`).join('')}</nav>` +
      (['analytics', 'students'].includes(view) ? `<p class="gm-flow-src ${src.demo ? 'demo' : ''}" role="status">${esc(src.text)}</p>` : '') +
      (view === 'exam' ? `<p class="muted gm-flow-src">Нэр бүхий шалгалтын дүн сурагчийн бүртгэлтэй холбогдож, зөвхөн эрх бүхий багшид харагдана. Хувийн мэдээлэлгүй түргэн шинжилгээ хийх бол <button type="button" class="gm-link" data-go="entry">нэргүй түргэн дүн</button> ашиглана.</p>` : '') +
      (view === 'entry' ? `<p class="muted gm-flow-src">Энд зөвхөн код, оноо оруулна — сурагчийн нэр, хувийн мэдээлэл оруулахгүй. Сурагчийн бүртгэлтэй холбох бол <button type="button" class="gm-link" data-go="exam">шалгалтаар оруулна</button>.</p>` : '');
  }
  function paintFlow(view) {
    document.querySelectorAll('.gm-flow-wrap').forEach(n => n.remove());
    if (!GRADE_VIEWS.includes(view) || view === 'grades') return;
    const v = $(view); if (!v) return;
    const box = document.createElement('div'); box.className = 'gm-flow-wrap'; box.innerHTML = flowBar(view);
    v.prepend(box);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gm-step]'); if (!b) return;
    const k = b.dataset.gmStep;
    if (k === 'report') { window.go('analytics'); setTimeout(() => { const a = $('gmCurrent_docx'); if (a) a.scrollIntoView({ block: 'center' }); }, 60); return; }
    window.go(k);
  });
  let hubSeq = 0;
  async function renderHub() {
    const root = $('gmGradesHub'); if (!root) return;
    const src = currentSource();
    const classSel = `<label>Анги<select class="mClassSel" id="gmHubClass"></select></label>`;
    const termOpts = ['1', '2', '3', '4'].map((t, i) => `<option value="${t}"${String(ctx.term || '2') === t ? ' selected' : ''}>${['I', 'II', 'III', 'IV'][i]} улирал</option>`).join('');
    root.innerHTML = `<section class="panel"><h2>Сонголт</h2><p class="muted">Энд сонгосон анги, хичээл, улирал шалгалт, ирц, улирлын дүнд автоматаар дамжина.</p>
      <div class="filters">${classSel}<label>Хичээл<input id="gmHubSubject" list="gmHubSubjects" value="${esc(ctx.subject || '')}" placeholder="Жишээ: Математик"></label><datalist id="gmHubSubjects"></datalist><label>Улирал<select id="gmHubTerm">${termOpts}</select></label></div></section>
      <div class="gm-steps">
        <section class="panel gm-step"><span class="gm-step-no">1</span><h3>Дүн оруулах</h3>
          <div class="gm-choice"><button class="primary" data-go="exam">Шалгалтаар оруулах</button><small>Нэр бүхий сурагчийн бүртгэлтэй холбогдоно. Сонгох даалгаврыг автоматаар засна.</small></div>
          <div class="gm-choice"><button data-go="entry">Нэргүй түргэн дүн</button><small>Зөвхөн код, оноо. Хувийн мэдээлэл оруулахгүй.</small></div></section>
        <section class="panel gm-step"><span class="gm-step-no">2</span><h3>Дүн шинжилгээ</h3><p class="muted">${esc(src.text)}</p><button data-go="analytics">Шинжилгээ харах</button></section>
        <section class="panel gm-step"><span class="gm-step-no">3</span><h3>Сурагч бүрийн дүн</h3><p class="muted">Шинжилгээнд нээлттэй дүнгийн сурагч тус бүр. Нэр бүхий сурагчийн бүх дүн, ирц хувийн хавтсанд харагдана.</p><div class="actions" style="margin:0"><button data-go="students">Сурагч бүрээр</button><button data-go="s360">Сурагчийн хавтас</button></div></section>
        <section class="panel gm-step"><span class="gm-step-no">4</span><h3>Улирлын дүн</h3><p class="muted">Шалгалтуудын жинлэсэн дүн, ахиц. Үнэлэгдээгүй сурагч 0 оноо гэж тооцогдохгүй.</p><button data-go="term">Улирлын дүн</button></section>
        <section class="panel gm-step"><span class="gm-step-no">5</span><h3>Тайлан, архив</h3><p class="muted">Word, Excel, PDF тайлан ба өмнөх дүнгийн архив.</p><button data-gm-step="report">Тайлан татах</button></section>
      </div>
      <section class="panel" style="margin-top:16px"><div class="row"><h2>Сүүлийн шалгалтууд</h2><button data-go="exam">Бүгд</button></div><div id="gmHubExams" class="list"><p class="muted">${signedIn() ? 'Ачаалж байна…' : 'Нэвтэрсний дараа харагдана.'}</p></div></section>`;
    // Ангийн сонголтыг бусад модультай ижил болгоно
    const mine = $('gmHubClass'), other = [...document.querySelectorAll('.mClassSel')].find(s => s !== mine && s.options.length);
    if (mine && other) { mine.innerHTML = other.innerHTML; mine.value = other.value; }
    const dl = $('gmHubSubjects'), exSubj = $('examSubjects'); if (dl && exSubj) dl.innerHTML = exSubj.innerHTML;
    if (!signedIn()) return;
    const n = ++hubSeq, classId = mine ? mine.value : '';
    try {
      let q = C().sb.from('gm_exams').select('id,class_id,subject,title,exam_date,term,kind').order('exam_date', { ascending: false }).limit(6);
      if (classId) q = q.eq('class_id', classId);
      const { data, error } = await q; if (n !== hubSeq) return; if (error) throw error;
      const box = $('gmHubExams'); if (!box) return;
      box.innerHTML = (data || []).length ? data.map(e => `<button class="li" data-gm-open-exam="${esc(e.id)}"><span><strong>${esc(e.title)}</strong><br><small>${esc(e.subject)} · ${esc(e.kind)} · ${e.term}-р улирал · ${esc(String(e.exam_date).replaceAll('-', '.'))}</small></span><span class="tag">Нээх</span></button>`).join('') : '<p class="muted">Энэ ангид шалгалт бүртгэгдээгүй байна. «Шалгалтаар оруулах» дээр дарж эхэлнэ үү.</p>';
    } catch (_) { const box = $('gmHubExams'); if (box) box.innerHTML = '<p class="error">Шалгалтын жагсаалт ачаалагдсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.</p>'; }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gm-open-exam]'); if (!b) return;
    const id = b.dataset.gmOpenExam; window.go('exam');
    let tries = 0; const t = setInterval(() => { const x = document.querySelector(`#examList [data-exam="${CSS.escape(id)}"]`); if (x || ++tries > 30) { clearInterval(t); if (x) x.click(); } }, 100);
  });

  /* ───────── 4. Доод цэсийн идэвхтэй таб ───────── */
  function tabFor(v) { if (v === 'home') return 'home'; if (v === 'pulse') return 'pulse'; if (GRADE_VIEWS.includes(v)) return 'grades'; if (v === 'ai' || v === 'ailibrary') return 'ai'; return 'modules'; }
  function markTabs(v) {
    const tab = tabFor(v);
    document.querySelectorAll('#mobile button[data-go]').forEach(b => { const on = b.dataset.go === tab; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }

  /* ───────── 5. go() давхарга ───────── */
  const prevGo = window.go;
  window.go = v => {
    prevGo(v);
    const now = (document.querySelector('.view.show') || {}).id || v;
    document.body.dataset.gmView = now;
    markTabs(now); paintFlow(now); applyContext(now);
    if (now === 'grades') renderHub();
    if (now === 'modules') buildMenu();
  };

  /* ───────── 6. Алдааг ойлгомжтой монгол хэлээр ───────── */
  const RULES = [
    [/row-level security|permission denied|42501|not authorized|unauthorized|forbidden|403/i, 'Танд энэ үйлдлийг хийх эрх алга. Анги, хичээлийн оноолтоо эсвэл ашиглах эрхийн хугацаагаа шалгана уу.'],
    [/duplicate key|23505|already exists/i, 'Ийм бичлэг аль хэдийн байна. Давхардсан мэдээллээ шалгана уу.'],
    [/foreign key|23503/i, 'Холбогдох бичлэг олдсонгүй, эсвэл өөр мэдээлэлтэй холбоотой тул устгах боломжгүй.'],
    [/not-null|null value in column|23502/i, 'Заавал бөглөх талбар дутуу байна.'],
    [/check constraint|23514/i, 'Оруулсан утга зөвшөөрөгдөх хязгаараас гадуур байна.'],
    [/invalid input syntax|22P02|invalid input value/i, 'Оруулсан утгын хэлбэр буруу байна.'],
    [/invalid login credentials/i, 'И-мэйл эсвэл нууц үг буруу байна.'],
    [/user already registered|already been registered/i, 'Энэ и-мэйлээр бүртгэл үүссэн байна. Нэвтэрнэ үү.'],
    [/email not confirmed/i, 'И-мэйлээ баталгаажуулна уу. Ирсэн захидал дахь холбоос дээр дарна.'],
    [/password should be|weak password|password is too/i, 'Нууц үг хэт энгийн эсвэл богино байна. Хамгийн багадаа 8 тэмдэгт ашиглана уу.'],
    [/jwt|session (?:not found|missing|expired)|refresh token|not authenticated|auth session missing/i, 'Нэвтрэх хугацаа дууссан. Дахин нэвтэрнэ үү.'],
    [/rate limit|too many requests|429/i, 'Хэт олон хүсэлт илгээлээ. Түр хүлээгээд дахин оролдоно уу.'],
    [/payload too large|413|maximum allowed size|file size/i, 'Файл хэт том байна. 10 MB хүртэлх файл сонгоно уу.'],
    [/mime type|invalid_mime|not supported/i, 'Энэ төрлийн файл дэмжигдэхгүй. PDF, зураг, Word эсвэл Excel файл сонгоно уу.'],
    [/non-2xx|edge function|functionshttperror|functionsfetcherror|functionsrelayerror/i, 'Ухаалаг туслах түр хариу өгсөнгүй. Хэсэг хугацааны дараа дахин оролдоно уу.'],
    [/timeout|timed out|57014|aborted/i, 'Хариу ирэхгүй удлаа. Дахин оролдоно уу.'],
    [/failed to fetch|networkerror|network request failed|load failed|err_internet|offline/i, 'Интернэт холболтоо шалгаад дахин оролдоно уу.']
  ];
  const LATIN = /[A-Za-z]{3,}[^А-Яа-яӨөҮүЁё]*[A-Za-z]{3,}/;
  const KEEP = /^(?:[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/\S+|Excel|Word|PDF|CSV|AI|OK)$/i;
  const SCOPE = '.error,[role="alert"],[role="status"],[aria-live]';
  function human(text) {
    const s = String(text || '').trim();
    if (!s || !LATIN.test(s) || /[А-Яа-яӨөҮү]{4,}/.test(s) || KEEP.test(s)) return null;
    for (const [re, msg] of RULES) if (re.test(s)) return msg;
    if (/error|fail|invalid|denied|violat|unexpected|exception|cannot|could not|unable|missing|undefined|null/i.test(s)) return 'Үйлдэл амжилтгүй боллоо. Дахин оролдоно уу. Давтагдвал «Санал хүсэлт» хэсгээр мэдэгдэнэ үү.';
    return null;
  }
  window.gmHumanError = t => human(t) || t;
  function fixNode(el) {
    if (!el || el.nodeType !== 1 || el.children.length) return;
    const m = human(el.textContent); if (m) { console.warn('[Багш+] Алдааны эх текст:', el.textContent); el.textContent = m; }
  }
  new MutationObserver(list => {
    for (const r of list) {
      const t = r.type === 'characterData' ? r.target.parentElement : r.target;
      if (t && t.closest && t.closest(SCOPE)) fixNode(t.closest(SCOPE));
      r.addedNodes && r.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches(SCOPE)) fixNode(n); n.querySelectorAll && n.querySelectorAll(SCOPE).forEach(fixNode); } });
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  const nativeAlert = window.alert.bind(window);
  window.alert = m => nativeAlert(human(m) || m);

  /* ───────── 7. Файл сонгох товч (монгол) ───────── */
  function enhanceFiles(scope) {
    (scope || document).querySelectorAll('input[type=file]:not([data-gm-file])').forEach(inp => {
      inp.dataset.gmFile = '1'; inp.classList.add('gm-file-native');
      const wrap = document.createElement('span'); wrap.className = 'gm-file';
      const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = inp.multiple ? 'Файлууд сонгох' : 'Файл сонгох';
      const name = document.createElement('small'); name.textContent = 'Файл сонгоогүй';
      btn.onclick = () => inp.click();
      inp.addEventListener('change', () => { const f = [...(inp.files || [])]; name.textContent = !f.length ? 'Файл сонгоогүй' : f.length === 1 ? f[0].name : f.length + ' файл сонгосон'; });
      inp.form && inp.form.addEventListener('reset', () => setTimeout(() => { name.textContent = 'Файл сонгоогүй'; }, 0));
      inp.after(wrap); wrap.append(btn, name);
    });
  }
  new MutationObserver(list => { for (const r of list) r.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.matches('input[type=file]') || n.querySelector && n.querySelector('input[type=file]'))) enhanceFiles(n.parentElement || n); }); })
    .observe(document.body, { subtree: true, childList: true });

  /* ───────── 8. Загвар ───────── */
  const css = document.createElement('style');
  css.textContent = `
  .gm-flow{display:flex;gap:6px;overflow-x:auto;padding:4px;margin:0 0 10px;border:1px solid var(--line);border-radius:14px;background:var(--panel);scrollbar-width:none}
  .gm-flow::-webkit-scrollbar{display:none}
  .gm-flow button{flex:0 0 auto;border:0;background:transparent;padding:8px 12px;border-radius:10px;font-size:13px;color:var(--muted);white-space:nowrap}
  .gm-flow button.active{background:var(--lilac);color:#211b40;font-weight:700}
  .gm-flow-src{margin:0 0 14px;font-size:13px}.gm-flow-src.demo{color:var(--rose)}
  .gm-link{border:0;background:none;padding:0;color:var(--lilac);text-decoration:underline;font:inherit;cursor:pointer}
  .gm-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-top:16px}
  .gm-guide-more{margin-top:8px}
  .gm-step{position:relative;display:flex;flex-direction:column;gap:8px}.gm-step h3{margin:0 0 0 38px;line-height:28px}.gm-step p{margin:0;flex:1}
  .gm-step-no{position:absolute;left:18px;top:18px;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:var(--lilac);color:#211b40;font-weight:800;font-size:14px}
  .gm-choice{display:grid;gap:4px;margin-top:4px}.gm-choice button{justify-self:start}
  .gm-home-school{margin:6px 0 0;font-size:13px}.gm-home-school #schoolBadge:empty+small:empty{display:none}
  .gm-quick-4{grid-template-columns:repeat(4,minmax(0,1fr))}
  @media(max-width:520px){.gm-quick-4{grid-template-columns:repeat(2,minmax(0,1fr))}}
  body:not([data-gm-view="home"]):not([data-gm-view="profile"]) #trialBanner{padding:10px 14px;margin-bottom:12px!important}
  body:not([data-gm-view="home"]):not([data-gm-view="profile"]) #trialBanner #bannerText{display:none}
  .gm-file-native{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;overflow:hidden!important;clip:rect(0 0 0 0)}
  .gm-file{display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap;margin:6px 0}
  @media(min-width:851px) and (max-width:1100px){.layout{grid-template-columns:180px minmax(0,1fr)}main{padding:20px}}
  @media(min-width:600px) and (max-width:850px){main{padding:20px 22px 110px}.gm-steps{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:850px){
    #profile .gm-ptab-off{display:none!important}
    #profile .gm-account-links button.active{background:var(--lilac);color:#211b40;font-weight:700}
    #pulseList .li{display:grid;gap:8px;padding:10px 12px}
    #pulseList .pills{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px}
    #pulseList .pills button{padding:9px 0;font-size:10.5px;letter-spacing:-.2px;min-width:0;white-space:nowrap;overflow:visible;border-radius:10px}
  }
  tr.gm-fold-row{display:none}
  .gm-date-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 2px}
  .gm-date-chips button{padding:5px 10px;font-size:12px;border-radius:999px}
  .gm-collapse>h3{cursor:pointer;margin:0;display:flex;justify-content:space-between;align-items:center}
  .gm-collapse>h3::after{content:'▾';font-size:14px;color:var(--muted);transition:transform .2s}
  .gm-collapse.closed>h3::after{transform:rotate(-90deg)}
  .gm-collapse.closed>:not(h3){display:none!important}
  .gm-collapse:not(.closed)>h3{margin-bottom:10px}
  .gm-usage-note{margin-top:6px}.gm-usage-note summary{cursor:pointer;font-size:13px;color:var(--muted)}
  .gm-fold{margin:10px 0 0;width:100%}
  `;
  document.head.append(css);


  /* ───────── 9. Эхлэх хөтөч: зөвхөн дараагийн алхмууд ───────── */
  let guideAll = false;
  function compactGuide() {
    const box = $('gmGuideSteps'); if (!box) return;
    const arts = [...box.querySelectorAll('article')]; if (!arts.length) return;
    let shown = 0;
    arts.forEach(a => { const done = a.querySelector('input[type=checkbox]') && a.querySelector('input[type=checkbox]').checked; const show = guideAll || (!done && shown < 2); if (show && !done) shown++; a.hidden = !show; });
    let more = $('gmGuideMore');
    if (!more) { more = document.createElement('button'); more.type = 'button'; more.id = 'gmGuideMore'; more.className = 'gm-guide-more'; more.onclick = () => { guideAll = !guideAll; compactGuide(); }; box.after(more); }
    const hiddenN = arts.filter(a => a.hidden).length;
    more.hidden = !guideAll && !hiddenN; more.textContent = guideAll ? 'Зөвхөн дараагийн алхмууд' : 'Бүх алхмыг харах (' + arts.length + ')';
  }
  const gs = $('gmGuideSteps'); if (gs) new MutationObserver(() => compactGuide()).observe(gs, { childList: true });
  document.addEventListener('change', e => { if (e.target && e.target.matches && e.target.matches('[data-guide-check]')) setTimeout(compactGuide, 0); });


  /* ───────── 10. Утсанд богиносгох ───────── */
  // Профайл: утас, таблет дээр хэсгүүдийг таб болгож нэг нэгээр нь харуулна
  const PTABS = { gmAccountRights: ['gmAccountRights', 'gmAccountPlans'], gmPersonalPanel: ['gmPersonalPanel'], gmAccountNotifs: ['gmAccountNotifs'] };
  function setProfileTab(id) {
    const root = $('profile'); if (!root) return;
    if (!PTABS[id] || ($(id) && $(id).hidden)) id = 'gmAccountRights';
    root.dataset.gmPtab = id;
    Object.entries(PTABS).forEach(([k, ids]) => ids.forEach(x => { const s = $(x); if (s) s.classList.toggle('gm-ptab-off', k !== id); }));
    root.querySelectorAll('[data-gm-account-jump]').forEach(b => { const on = b.dataset.gmAccountJump === id; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gm-account-jump],[data-gm-account-open],#gmHomeNotifs'); if (!b) return;
    setProfileTab(b.dataset.gmAccountJump || b.dataset.gmAccountOpen || 'gmAccountNotifs');
  }, true);
  window.addEventListener('gm:account', () => setProfileTab(($('profile') || {}).dataset ? $('profile').dataset.gmPtab : ''));

  // Урт хүснэгт: эхний 10 мөрийг харуулж, үлдсэнийг товчоор нээнэ
  const LONG = 10, openTables = new WeakSet();
  function foldTables(scope) {
    (scope || document).querySelectorAll('#matrix table, #pulseSummary table, #termBody table').forEach(t => {
      const rows = [...t.querySelectorAll('tbody tr')]; const host = t.closest('.scroll') || t;
      let btn = host.nextElementSibling && host.nextElementSibling.classList.contains('gm-fold') ? host.nextElementSibling : null;
      if (rows.length <= LONG + 2) { rows.forEach(r => r.classList.remove('gm-fold-row')); if (btn) btn.remove(); return; }
      const open = openTables.has(t);
      rows.forEach((r, i) => r.classList.toggle('gm-fold-row', !open && i >= LONG));
      if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.className = 'gm-fold'; host.after(btn); }
      btn.textContent = open ? 'Хураах' : `Бүх ${rows.length} мөрийг харах`;
      btn.onclick = () => { if (openTables.has(t)) openTables.delete(t); else openTables.add(t); foldTables(); if (!openTables.has(t)) host.scrollIntoView({ block: 'nearest' }); };
    });
  }
  let foldTimer = 0;
  new MutationObserver(() => { if (foldTimer) return; foldTimer = setTimeout(() => { foldTimer = 0; foldTables(); }, 60); }).observe(document.body, { subtree: true, childList: true });


  // Хичээлийн төлөвлөлт: «AI-аар төлөвлөх» хэсгийг утсанд хураасан байдлаар
  function foldPlannerAi() {
    document.querySelectorAll('#lpBody .panel > h3').forEach(h => {
      if (h.dataset.gmFold || !/AI-аар төлөвлөх/.test(h.textContent)) return;
      const box = h.parentElement; h.dataset.gmFold = '1'; box.classList.add('gm-collapse');
      if (matchMedia('(max-width:850px)').matches) box.classList.add('closed');
      h.setAttribute('role', 'button'); h.tabIndex = 0;
      const sync = () => h.setAttribute('aria-expanded', box.classList.contains('closed') ? 'false' : 'true');
      const toggle = () => { box.classList.toggle('closed'); sync(); };
      h.onclick = toggle; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }; sync();
    });
  }
  const lp = $('lpBody'); if (lp) new MutationObserver(foldPlannerAi).observe(lp, { childList: true, subtree: true });


  /* ───────── 11. Өнгөрсөн хугацааг нөхөж бичих ───────── */
  const ubDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar' }).format(new Date());
  const pad = n => String(n).padStart(2, '0');
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  function shiftDay(day, kind) {
    const [y, m, d] = day.split('-').map(Number);
    if (kind === 'today') return ubDay();
    if (kind === 'yesterday') { const x = new Date(Date.UTC(y, m - 1, d - 1)); return x.toISOString().slice(0, 10); }
    const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; return `${py}-${pad(pm)}-${pad(Math.min(d, lastDay(py, pm)))}`;
  }
  function prevMonthRange() { const [y, m] = ubDay().split('-').map(Number); const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; return [`${py}-${pad(pm)}-01`, `${py}-${pad(pm)}-${pad(lastDay(py, pm))}`]; }
  const fire = el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  // Бүртгэлийн огнооны талбарууд: Өнөөдөр · Өчигдөр · Өнгөрсөн сар
  const ENTRY = '#pulseDate,#lpDate,input[name="entry_at"],input[name="contact_at"],input[name="event_date"],input[name="assessed_on"],input[name="action_date"],input[name="responded_on"]';
  function addDateChips(scope) {
    (scope || document).querySelectorAll(ENTRY).forEach(inp => {
      if (inp.dataset.gmChips) return; inp.dataset.gmChips = '1';
      const box = document.createElement('span'); box.className = 'gm-date-chips';
      box.innerHTML = '<button type="button" data-k="today">Өнөөдөр</button><button type="button" data-k="yesterday">Өчигдөр</button><button type="button" data-k="prev">Өнгөрсөн сар</button>';
      box.addEventListener('click', e => {
        const b = e.target.closest('button[data-k]'); if (!b) return;
        const dt = inp.type === 'datetime-local', cur = (inp.value || ubDay()).slice(0, 10), time = dt ? (inp.value.slice(11, 16) || '12:00') : '';
        const base = b.dataset.k === 'today' ? ubDay() : shiftDay(b.dataset.k === 'prev' ? cur : ubDay(), b.dataset.k);
        inp.value = dt ? `${base}T${time}` : base; fire(inp);
      });
      inp.after(box);
    });
  }
  // Тайлангийн хугацаа: «Өнгөрсөн сар» товч
  const RANGES = [['wrFrom', 'wrTo', 'wrRun'], ['lpFrom', 'lpTo', null], ['wpFrom', 'wpTo', null]];
  function addPrevMonthButtons() {
    RANGES.forEach(([a, b, run]) => {
      const A = $(a), B = $(b); if (!A || !B || A.dataset.gmPrev) return; A.dataset.gmPrev = '1';
      const host = (A.closest('section,.panel') || A.parentElement).querySelector('.actions') || A.closest('.filters'); if (!host) return;
      const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Өнгөрсөн сар';
      btn.onclick = () => { const [f, t] = prevMonthRange(); A.value = f; B.value = t; fire(A); fire(B); if (run && $(run)) $(run).click(); };
      const first = host.querySelector('button'); host.insertBefore(btn, first ? first.nextSibling : null);
    });
  }
  let chipTimer = 0;
  new MutationObserver(() => { if (chipTimer) return; chipTimer = setTimeout(() => { chipTimer = 0; addDateChips(); addPrevMonthButtons(); }, 80); }).observe(document.body, { subtree: true, childList: true });

  /* ───────── Эхлүүлэх ───────── */
  buildMenu(); enhanceFiles(); compactGuide(); setProfileTab('gmAccountRights'); foldTables(); addDateChips(); addPrevMonthButtons();
  window.addEventListener('gm:account', () => { const v = (document.querySelector('.view.show') || {}).id; if (v === 'grades') renderHub(); fillHeader(); });
  const start = (document.querySelector('.view.show') || {}).id || 'home';
  document.body.dataset.gmView = start; markTabs(start); paintFlow(start);
})();
