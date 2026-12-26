/* GymLog 40+ — интерфейс. Экраны: Онбординг → Главная (неделя) → Тренировка → Дневник → Прогресс → Питание → Настройки */
(function () {
  var L = window.GymLogic, DB = window.GymDB, EX = window.EX_BY_CODE;
  var P = null;
  var appEl, navEl, toastEl;
  var rTimer = null;
  var pickDate = null; // какой день открыт в выборе тренировки

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function num(v) { return v === '' || v == null ? null : Number(v); }
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
  }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

  // ================= ОНБОРДИНГ =================
  function screenOnboarding() {
    var days = [1, 2, 3, 4, 5, 6, 7];
    return '<div class="wrap onboarding">' +
      '<div class="hero"><div class="logo">G4+</div><h1>GymLog 40+</h1>' +
      '<p class="muted">Дневник тренировок: зал, футбол, дом и питание. Данные хранятся только на этом устройстве (SQLite).</p></div>' +
      '<div class="card">' +
      '<h2>Профиль</h2>' +
      '<label>Имя<input id="ob_name" placeholder="Как обращаться"></label>' +
      '<div class="row2"><label>Возраст<input id="ob_age" type="number" value="40"></label>' +
      '<label>Вес, кг<input id="ob_weight" type="number" step="0.1" value="100"></label></div>' +
      '<div class="row2"><label>Рост, см<input id="ob_height" type="number" value="180"></label>' +
      '<label>Пол<select id="ob_sex"><option value="м">мужской</option><option value="ж">женский</option></select></label></div>' +
      '<label>Аллергии<textarea id="ob_allergies" rows="2" placeholder="например: пыльца, молочный белок"></textarea></label>' +
      '<label>Ограничения<textarea id="ob_restrictions" rows="2">приседания исключены (спина, колени); пах — при боли замена упражнения</textarea></label>' +
      '</div>' +
      '<div class="card">' +
      '<h2>Режим недели</h2>' +
      '<div class="mode-row">' +
      '<button type="button" class="mode on" data-act="mode" data-mode="A"><b>Режим A</b><span>2 зала + футбол 2 раза в неделю</span></button>' +
      '<button type="button" class="mode" data-act="mode" data-mode="B"><b>Режим B</b><span>3 зала в неделю без футбола</span></button>' +
      '</div>' +
      '<div id="ob_football_box">' +
      '<div class="muted small" style="margin:10px 0 6px">Дни футбола</div>' +
      '<div class="chips" id="ob_days">' + days.map(function (d) { return '<button type="button" class="chip' + ([2, 6].indexOf(d) >= 0 ? ' on' : '') + '" data-act="chip" data-dow="' + d + '">' + L.DOW_RU[d - 1] + '</button>'; }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" id="ob_hard" checked> Зал не ставить на день футбола и на следующий день, если отмечено «тяжело после футбола»</label>' +
      '</div>' +
      '<p class="muted small">Приседания и упражнения, провоцирующие боль в коленях, паху и спине, в приложении исключены. При усилении боли или отёчности — обратитесь к врачу.</p>' +
      '<button class="btn btn-primary big" data-act="ob_save" id="ob_save">Сохранить и начать</button>' +
      '</div></div>';
  }

  // ================= ГЛАВНАЯ =================
  async function screenHome() {
    var today = L.iso(new Date());
    var ws = L.weekStart(today), we = L.addDays(ws, 6);
    var hard = await DB.hardAfterDates();
    var defGym = L.defaultGymCount(P.mode);
    var gymCount = DB.weekGymCount(ws, defGym);
    var overrides = DB.dayPlansMap(ws, we);
    var plan = L.planWeek({ weekStart: ws, mode: P.mode, footballDays: P.football_days || [], hardAfterDates: hard, gymCount: gymCount, overrides: overrides });
    var gymPlanN = plan.filter(function (d) { return d.kind === 'gym'; }).length;
    var fbPlanN = plan.filter(function (d) { return d.kind === 'football'; }).length;
    var manualN = plan.filter(function (d) { return d.manual; }).length;
    var wks = await DB.workoutsInRange(ws, we);
    var byDate = {};
    wks.forEach(function (w) { if (!byDate[w.date]) byDate[w.date] = w; });
    var doneCount = plan.filter(function (d) { return byDate[d.date] && byDate[d.date].status !== 'planned'; }).length;
    var plannedCount = plan.filter(function (d) { return d.kind !== 'rest'; }).length;

    var strip = plan.map(function (d) {
      var w = byDate[d.date];
      var kcls = d.kind === 'football' ? ' fb' : d.kind === 'gym' ? ' gym' : d.kind === 'cardio' ? ' cardio' : d.kind === 'home' ? ' home' : '';
      var cls = 'ws' + (d.date === today ? ' today' : '') + (w ? ' done' : '') + kcls + (d.manual ? ' man' : '') + (pickDate === d.date ? ' sel' : '');
      return '<button class="' + cls + '" data-act="pickday" data-date="' + d.date + '"><span class="ws-d">' + d.dowName + '</span><span class="ws-n">' + L.parseISO(d.date).getDate() + '</span><i></i></button>';
    }).join('');

    var cards = plan.map(function (d) {
      var w = byDate[d.date];
      var tpl = d.kind === 'gym' ? L.gymTemplateByIndex(0) : null;
      var title = d.kind === 'gym' ? 'Зал · тренировка' : (d.kind === 'football' ? 'Футбол' : 'Отдых');
      var kindCls = d.kind === 'gym' ? 'k-gym' : (d.kind === 'football' ? 'k-fb' : (d.kind === 'cardio' ? 'k-cardio' : (d.kind === 'home' ? 'k-home' : 'k-rest')));
      var kindTxt = d.kind === 'gym' ? 'Зал' : (d.kind === 'football' ? 'Футбол' : (d.kind === 'cardio' ? 'Кардио' : (d.kind === 'home' ? 'Дом' : 'Отдых')));
      var actions = '';
      var wTxt = w ? (w.status === 'planned' ? 'Продолжить' : 'Открыть') : '';
      if (w) {
        actions = '<a class="btn btn-ghost" href="#/workout/' + w.id + '">' + wTxt + ': ' + esc(w.focus || w.type) + '</a>';
      }
      if (d.kind === 'football') {
        actions += '<button class="btn ' + (w ? 'btn-ghost' : 'btn-primary') + '" data-act="start" data-type="football" data-date="' + d.date + '" data-tpl="FOOTBALL">' + (w ? 'Ещё футбол' : 'Отметить футбол') + '</button>';
      } else if (d.kind === 'gym') {
        actions += '<button class="btn ' + (w ? 'btn-ghost' : 'btn-primary') + '" data-act="start" data-type="gym" data-date="' + d.date + '">Начать тренировку в зале</button>';
      } else if (d.kind === 'cardio') {
        actions += '<button class="btn ' + (w ? 'btn-ghost' : 'btn-primary') + '" data-act="start" data-type="cardio" data-date="' + d.date + '" data-tpl="CARDIO">Кардио</button>';
      } else if (d.kind === 'home') {
        actions += '<button class="btn ' + (w ? 'btn-ghost' : 'btn-primary') + '" data-act="start" data-type="home" data-date="' + d.date + '" data-tpl="HOME">Дом-тренировка</button>';
      } else if (!w) {
        actions += '<button class="btn btn-ghost" data-act="start" data-type="home" data-date="' + d.date + '" data-tpl="HOME">Дом-тренировка</button>' +
          '<button class="btn btn-ghost" data-act="start" data-type="cardio" data-date="' + d.date + '" data-tpl="CARDIO">Кардио</button>';
      }
      return '<section class="card day' + (d.date === today ? ' today' : '') + '" data-date="' + d.date + '">' +
        '<div class="day-head"><div class="day-date">' + d.dowName + ' · ' + L.fmtDate(d.date) + (d.date === today ? ' <span class="tag">сегодня</span>' : '') + '</div>' +
        '<div class="day-right"><span class="kind ' + kindCls + '">' + kindTxt + '</span>' +
        '<button class="mini" data-act="pickday" data-date="' + d.date + '">' + (d.manual ? 'Изменить' : 'Выбрать') + '</button></div></div>' +
        '<div class="day-title">' + esc(suggestTitle(d, w, tpl)) + '</div>' +
        (d.reason ? '<div class="muted small">' + esc(d.reason) + '</div>' : '') +
        '<div class="day-actions">' + actions + '</div>' +
        '</section>';
    }).join('');

    var sheet = pickDate ? daySheet(plan) : '';

    return '<div class="wrap">' +
      '<header class="top"><div><div class="muted small">Привет, ' + esc(P.name || 'друг') + '</div><h1>Неделя ' + L.fmtDate(ws) + ' – ' + L.fmtDate(we) + '</h1></div>' +
      '<span class="badge">Режим ' + esc(P.mode) + '</span></header>' +
      '<div class="weekstrip">' + strip + '</div>' +
      '<p class="hint-day">Нажмите на день недели — выберите, что в нём: футбол, тренажёрка, кардио или дом.' + (manualN ? ' Сейчас вручную задано дней: ' + manualN + '.' : '') + '</p>' +
      '<div class="card flex-plan">' +
      '<div class="flex-head"><b id="wk_gym_title">Зал на этой неделе: ' + gymCount + '</b><span class="muted small">' + (gymCount === defGym ? 'как в режиме ' + esc(P.mode) : 'режим ' + esc(P.mode) + ' → ' + defGym + ', стоит ' + gymCount) + '</span></div>' +
      '<div class="chips">' + [1, 2, 3, 4].map(function (n) { return '<button class="chip' + (n === gymCount ? ' on' : '') + '" data-act="weekgym" data-n="' + n + '">' + n + '</button>'; }).join('') +
      '<button class="chip' + (gymCount === defGym ? ' on' : '') + '" data-act="weekgym" data-n="' + defGym + '">как в режиме</button></div>' +
      '<p class="muted small">Меняйте хоть каждую неделю: 3 зала на одной, 2 на следующей. История, рекорды и отчёт остаются, перестраивается только план — этой и следующих недель.</p></div>' +
      '<div class="card stat-line"><div><b>' + doneCount + '</b><span>сделано</span></div><div><b>' + plannedCount + '</b><span>в плане</span></div><div><b>' + (fbPlanN ? gymPlanN + '+' + fbPlanN : gymPlanN) + '</b><span>' + (fbPlanN ? 'зал + футбол' : 'зала в неделю') + '</span></div></div>' +
      '<div class="warn">При усилении боли или отёчности прекратите упражнение и обратитесь к врачу.</div>' +
      '<div class="daylist">' + cards + '</div>' +
      sheet +
      '</div>';
  }
  function daySheet(plan) {
    var d = plan.filter(function (x) { return x.date === pickDate; })[0];
    var cur = d ? (d.manual ? d.kind : '') : '';
    var name = d ? d.dowName + ' · ' + L.fmtDate(d.date) : '';
    var opts = L.DAY_KINDS.map(function (k) {
      return '<button class="dayopt' + (cur === k.kind ? ' on' : '') + '" data-act="setday" data-date="' + pickDate + '" data-kind="' + k.kind + '"><b>' + k.label + '</b><span>' + (k.template ? 'план и упражнения' : 'без тренировки') + '</span></button>';
    }).join('');
    return '<div class="sheet-back" data-act="closesheet"><div class="sheet">' +
      '<div class="sheet-head"><b>Чем заняться ' + esc(name) + '?</b><button class="mini" data-act="closesheet">Закрыть</button></div>' +
      '<div class="dayopts">' + opts + '</div>' +
      '<button class="chip' + (cur === '' ? ' on' : '') + '" data-act="setday" data-date="' + pickDate + '" data-kind="auto">Как в плане (автоматически)</button>' +
      '</div></div>';
  }
  function suggestTitle(d, w, tpl) {
    if (w) return w.focus || (w.type === 'football' ? 'Футбол' : w.type === 'gym' ? 'Зал' : w.type === 'home' ? 'Дом' : 'Кардио');
    if (d.kind === 'gym') return 'Зал · тренировка (10–12 упражнений)';
    if (d.kind === 'football') return 'Футбол · разминка и игра';
    if (d.kind === 'cardio') return 'Кардио · ходьба, велосипед, эллипс';
    if (d.kind === 'home') return 'Дом · резинки, кор, растяжка';
    return 'Отдых или лёгкая активность';
  }

  // ================= ТРЕНИРОВКА =================
  var PHASES = {
    gym: [
      { phase: 'before', label: 'До тренировки', fields: ['knees', 'back', 'swelling', 'swelling_time'] },
      { phase: 'after', label: 'После тренировки', fields: ['knees', 'back', 'swelling', 'swelling_time'] }
    ],
    home: [
      { phase: 'before', label: 'До тренировки', fields: ['knees', 'back', 'swelling', 'swelling_time'] },
      { phase: 'after', label: 'После тренировки', fields: ['knees', 'back', 'swelling', 'swelling_time'] }
    ],
    cardio: [
      { phase: 'before', label: 'До', fields: ['knees', 'back'] },
      { phase: 'after', label: 'После', fields: ['knees', 'back', 'swelling', 'swelling_time'] }
    ],
    football: [
      { phase: 'before', label: 'Пах до игры', fields: ['groin', 'knees'] },
      { phase: 'during', label: 'Пах во время игры', fields: ['groin'] },
      { phase: 'after', label: 'Пах после игры', fields: ['groin', 'knees', 'swelling', 'swelling_time', 'allergy_note'] }
    ]
  };
  var FIELD_LABEL = { knees: 'Колени 0–10', groin: 'Пах 0–10', back: 'Спина 0–10', swelling: 'Отёчность 0–10', swelling_time: 'Время суток', allergy_note: 'Аллергия (заметка)' };

  function fieldHtml(name, val) {
    if (name === 'swelling_time') {
      var opts = ['', 'утро', 'день', 'вечер', 'ночь'];
      return '<label class="fld">' + FIELD_LABEL[name] + '<select data-sym="' + name + '">' + opts.map(function (o) { return '<option value="' + o + '"' + (String(val || '') === o ? ' selected' : '') + '>' + (o || '—') + '</option>'; }).join('') + '</select></label>';
    }
    if (name === 'allergy_note') {
      return '<label class="fld fld-wide">' + FIELD_LABEL[name] + '<input data-sym="' + name + '" value="' + esc(val || '') + '" placeholder="например: чихание после улицы"></label>';
    }
    var v = val == null ? '' : String(val);
    var o2 = ['<option value="">—</option>'];
    for (var i = 0; i <= 10; i++) o2.push('<option value="' + i + '"' + (v === String(i) ? ' selected' : '') + '>' + i + '</option>');
    return '<label class="fld">' + FIELD_LABEL[name] + '<select data-sym="' + name + '">' + o2.join('') + '</select></label>';
  }

  function symFormHtml(w, ph) {
    var cur = (w.symptoms || []).filter(function (s) { return s.phase === ph.phase; })[0] || {};
    return '<div class="symform" data-phase="' + ph.phase + '"><div class="sym-title">' + ph.label + '</div><div class="symgrid">' +
      ph.fields.map(function (f) { return fieldHtml(f, cur[f]); }).join('') +
      '</div><button class="btn btn-ghost" data-act="saveSym" data-wid="' + w.id + '" data-date="' + w.date + '" data-phase="' + ph.phase + '">Сохранить «' + ph.label + '»</button></div>';
  }

  async function screenWorkout(id) {
    var w = await DB.getWorkout(id);
    if (!w) return '<div class="wrap"><div class="card">Тренировка не найдена. <a href="#/home">На главную</a></div></div>';
    var isFootball = w.type === 'football';
    var items = w.template ? L.templateItems(w.template) : [];
    var rep = w.replaced || {};
    var eff = items.map(function (c) { return rep[c] || c; });
    var setsByCode = {};
    (w.sets || []).forEach(function (s) { (setsByCode[s.exercise_code] = setsByCode[s.exercise_code] || []).push(s); });
    Object.keys(setsByCode).forEach(function (c) { if (eff.indexOf(c) < 0) eff.push(c); });

    var exCards = '';
    for (var i = 0; i < eff.length; i++) {
      var code = eff[i], ex = EX[code] || { name: code, group_name: '', scheme: '', how: '', knee: 0, groin: 0, back: 0 };
      var sets = setsByCode[code] || [];
      var last = sets[sets.length - 1];
      var hist = null;
      if (!last) { try { hist = await DB.lastSetOfCode(code); } catch (e) { hist = null; } }
      var pw = last ? last.weight : (hist ? hist.weight : '');
      var pr = last ? last.reps : (hist ? hist.reps : '');
      var rows = sets.map(function (s) {
        return '<tr><td>' + s.set_no + '</td><td>' + (s.weight > 0 ? s.weight + ' кг' : 'свой вес') + '</td><td>' + s.reps + '</td><td>' + (s.rpe == null ? '—' : s.rpe) + '</td>' +
          '<td><button class="x" data-act="delset" data-id="' + s.id + '" title="Удалить подход">×</button></td></tr>';
      }).join('');
      var histLine = '';
      if (hist) histLine = 'Прошлый раз (' + L.fmtDate(hist.date) + '): ' + (hist.weight > 0 ? hist.weight + ' кг' : 'свой вес') + ' × ' + hist.reps + (hist.rpe ? ' · RPE ' + hist.rpe : '');
      exCards += '<section class="card ex" data-code="' + code + '">' +
        '<div class="ex-head"><div><div class="ex-name">' + esc(ex.name) + '</div>' +
        '<div class="muted small">' + esc(ex.group_name) + (ex.equipment ? ' · ' + esc(ex.equipment) : '') + ' · ' + esc(ex.scheme) + '</div></div>' +
        '<button class="mini" data-act="sub" data-code="' + code + '" data-wid="' + w.id + '">Заменить</button></div>' +
        (sets.length ? '<table class="sets"><thead><tr><th>№</th><th>Вес</th><th>Повт</th><th>RPE</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' : '<div class="muted small empty">Подходов пока нет</div>') +
        '<div class="setform">' +
        '<input type="number" step="0.5" min="0" inputmode="decimal" data-f="weight" placeholder="кг" value="' + (pw === '' ? '' : pw) + '" aria-label="Вес">' +
        '<input type="number" min="0" inputmode="numeric" data-f="reps" placeholder="повт" value="' + (pr === '' ? '' : pr) + '" aria-label="Повторы">' +
        '<input type="number" step="0.5" min="1" max="10" inputmode="decimal" data-f="rpe" placeholder="RPE" aria-label="RPE">' +
        '<button class="btn btn-primary" data-act="addset" data-wid="' + w.id + '" data-code="' + code + '">+ Подход</button>' +
        '</div>' +
        (histLine ? '<div class="muted small hist">' + esc(histLine) + '</div>' : '') +
        (ex.how ? '<details><summary>Техника и ограничения</summary><p class="muted small">' + esc(ex.how) + (ex.knee >= 2 ? ' Нагрузка на колени: повышенная — при боли > 5/10 замените.' : '') + (ex.groin >= 2 ? ' Нагрузка на пах: повышенная — при боли > 5/10 замените.' : '') + '</p></details>' : '') +
        '</section>';
    }

    var symBlocks = (PHASES[w.type] || PHASES.gym).map(function (ph) { return symFormHtml(w, ph); }).join('');
    var footballExtra = isFootball ? '<div class="card"><label class="check"><input type="checkbox" id="w_hard"' + (w.hard_after ? ' checked' : '') + '> Тяжело после футбола (тогда завтра зал не ставим)</label>' +
      '<label>Насколько тяжело после игры (0–10)<input id="w_feel" type="number" min="0" max="10" value="' + (w.feel_after_football == null ? '' : w.feel_after_football) + '"></label>' +
      '<button class="btn btn-ghost" data-act="saveFootball" data-wid="' + w.id + '">Сохранить самочувствие</button></div>' : '';

    return '<div class="wrap workout">' +
      '<header class="top"><div><a href="#/home" class="back">←</a> <b>' + esc(w.focus || w.type) + '</b><div class="muted small">' + L.fmtDate(w.date) + ' · ' + (w.status === 'planned' ? 'идёт' : 'завершена') + (w.duration_min ? ' · ' + w.duration_min + ' мин' : '') + '</div></div></header>' +
      '<div class="warn">При усилении боли или отёчности прекратите упражнение и обратитесь к врачу.</div>' +
      (isFootball ? '<div class="card"><div class="muted small">Футбол: разминка «Мобильность» 8–10 мин, затем игра. Ниже — отметки паха до / во время / после.</div></div>' : '') +
      '<div class="exlist">' + exCards + '</div>' +
      footballExtra +
      '<div class="card"><h2>Симптомы</h2>' + symBlocks + '</div>' +
      '<div class="card"><h2>Заметка к тренировке</h2><textarea id="w_note" rows="2" placeholder="как прошло, что болело, что менять">' + esc(w.note || '') + '</textarea>' +
      '<button class="btn btn-ghost" data-act="saveNote" data-wid="' + w.id + '">Сохранить заметку</button></div>' +
      '<div class="card"><label>Длительность, мин<input id="w_dur" type="number" min="0" value="' + (w.duration_min || '') + '"></label>' +
      '<button class="btn btn-primary big" data-act="finish" data-wid="' + w.id + '">' + (w.status === 'planned' ? 'Завершить тренировку' : 'Сохранить и закрыть') + '</button>' +
      '<button class="btn btn-danger small-btn" data-act="delworkout" data-wid="' + w.id + '">Удалить тренировку</button></div>' +
      '<div class="timerbar" id="timerbar"><span id="timertext">Таймер отдыха: 90 с</span><button class="btn btn-ghost small-btn" data-act="timer">Старт</button></div>' +
      '</div>';
  }

  // ================= ДНЕВНИК =================
  async function screenDiary() {
    var list = await DB.listWorkouts(60);
    var exs = DB.listExercises();
    var rows = list.map(function (w) {
      var sym = DB.symptomsOfWorkout(w.id);
      var after = sym.filter(function (s) { return s.phase === 'after'; })[0] || {};
      var badges = [];
      if (after.knees != null) badges.push('колени ' + after.knees);
      if (after.groin != null) badges.push('пах ' + after.groin);
      if (after.back != null) badges.push('спина ' + after.back);
      if (after.swelling != null) badges.push('отёчность ' + after.swelling);
      var typeTxt = { gym: 'Зал', football: 'Футбол', home: 'Дом', cardio: 'Кардио' }[w.type] || w.type;
      return '<a class="card wrow" href="#/workout/' + w.id + '" data-type="' + w.type + '">' +
        '<div class="wrow-head"><b>' + L.fmtDate(w.date) + '</b><span class="kind k-' + (w.type === 'football' ? 'fb' : w.type === 'gym' ? 'gym' : 'rest') + '">' + typeTxt + '</span>' + (w.status === 'planned' ? '<span class="tag">не завершена</span>' : '') + '</div>' +
        '<div class="small">' + esc(w.focus || '') + '</div>' +
        '<div class="muted small">' + (w.sets_count || 0) + ' подходов' + (w.volume ? ' · ' + Math.round(w.volume) + ' кг тоннажа' : '') + (w.avg_rpe ? ' · RPE ' + w.avg_rpe : '') + '</div>' +
        (badges.length ? '<div class="badges">' + badges.map(function (b) { return '<span class="sym-badge">' + b + '</span>'; }).join('') + '</div>' : '') +
        '</a>';
    }).join('');
    var opts = exs.map(function (e) { return '<option value="' + e.code + '">' + esc(e.name) + '</option>'; }).join('');
    return '<div class="wrap">' +
      '<header class="top"><div><h1>Дневник</h1><div class="muted small">Все тренировки и история по упражнению</div></div></header>' +
      '<div class="card"><h2>История по упражнению</h2><select id="hist_ex">' + opts + '</select><div id="hist_out" class="muted small">Выберите упражнение</div></div>' +
      '<div class="filters chips" id="diary_filters"><button class="chip on" data-act="dfilter" data-type="">Все</button><button class="chip" data-act="dfilter" data-type="gym">Зал</button><button class="chip" data-act="dfilter" data-type="football">Футбол</button><button class="chip" data-act="dfilter" data-type="home">Дом</button><button class="chip" data-act="dfilter" data-type="cardio">Кардио</button></div>' +
      '<div id="diary_list">' + (rows || '<div class="card muted">Пока пусто</div>') + '</div></div>';
  }

  async function fillHistory(code) {
    var rows = DB.exerciseHistory(code, 10);
    var box = document.getElementById('hist_out');
    if (!box) return;
    if (!rows.length) { box.innerHTML = 'Нет данных по этому упражнению'; return; }
    var html = '<table class="tbl"><thead><tr><th>Дата</th><th>Лучший подход</th><th>Тоннаж</th><th>RPE</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + L.fmtDate(r.date) + '</td><td>' + (r.max_weight > 0 ? r.max_weight + ' кг · ' : '') + 'e1RM ' + Math.round(r.best * 10) / 10 + '</td><td>' + Math.round(r.volume) + '</td><td>' + (r.avg_rpe == null ? '—' : r.avg_rpe) + '</td></tr>'; }).join('') +
      '</tbody></table>';
    box.innerHTML = html;
  }

  // ================= ПРОГРЕСС =================
  var repPeriod = '30d';
  async function screenProgress() {
    var today = L.iso(new Date());
    var from, to = today, label;
    if (repPeriod === '30d') { from = L.addDays(today, -29); label = 'последние 30 дней'; }
    else { from = L.monthStart(repPeriod + '-01'); to = L.monthEnd(from); if (to > today) to = today; label = 'месяц ' + repPeriod; }
    var data = DB.exportData();
    var rep = L.buildReport(data, from, to);
    var S = rep.symptoms;
    function symRow(label, st) { return '<tr><td>' + label + '</td><td>' + (st.n ? st.avg : '—') + '</td><td>' + (st.n ? st.max : '—') + '</td><td>' + st.n + '</td></tr>'; }
    var exRows = rep.exercises.length ? rep.exercises.map(function (r) {
      var cls = r.status === 'прогресс' ? 'st-up' : (r.status === 'регресс' ? 'st-down' : (r.status === 'плато' ? 'st-flat' : 'st-na'));
      return '<tr><td>' + esc(r.name) + '</td><td>' + r.sessions + '</td><td>' + (r.first == null ? '—' : r.first) + ' → ' + (r.last == null ? '—' : r.last) + '</td><td>' + (r.delta_pct == null ? '—' : (r.delta_pct > 0 ? '+' : '') + r.delta_pct + '%') + '</td><td><span class="' + cls + '">' + r.status + '</span></td></tr>';
    }).join('') : '<tr><td colspan="5" class="muted">Нет завершённых тренировок за период</td></tr>';
    var months = [];
    for (var k = 0; k < 4; k++) { var d = L.parseISO(today); d.setDate(1); d.setMonth(d.getMonth() - k); months.push(L.iso(d).slice(0, 7)); }
    var periodHtml = '<div class="chips"><button class="chip' + (repPeriod === '30d' ? ' on' : '') + '" data-act="period" data-p="30d">30 дней</button>' + months.map(function (m) { return '<button class="chip' + (repPeriod === m ? ' on' : '') + '" data-act="period" data-p="' + m + '">' + m + '</button>'; }).join('') + '</div>';
    var recs = rep.recommendations.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
    var allerg = rep.allergy_notes.length ? rep.allergy_notes.map(function (a) { return '<li>' + L.fmtDate(a.date) + ': ' + esc(a.text) + '</li>'; }).join('') : '<li class="muted">Заметок об аллергии нет</li>';
    return '<div class="wrap">' +
      '<header class="top"><div><h1>Прогресс</h1><div class="muted small">' + label + ' (' + L.fmtDate(from) + ' – ' + L.fmtDate(to) + ')</div></div></header>' +
      periodHtml +
      '<div class="card stat-line"><div><b>' + rep.workouts + '</b><span>тренировок</span></div><div><b>' + rep.sets + '</b><span>подходов</span></div><div><b>' + rep.volume_kg + '</b><span>кг тоннажа</span></div><div><b>' + (rep.avg_rpe == null ? '—' : rep.avg_rpe) + '</b><span>средний RPE</span></div></div>' +
      '<div class="card"><h2>Упражнения: прогресс и плато</h2><table class="tbl"><thead><tr><th>Упражнение</th><th>Сессий</th><th>Было → стало</th><th>Δ</th><th>Статус</th></tr></thead><tbody>' + exRows + '</tbody></table>' +
      '<div class="muted small">Показатель — лучший подход сессии: вес × (1 + повторы/30) для упражнений с весом, иначе повторы/секунды. Прогресс: +3% и больше, плато: в пределах ±3%, регресс: −3% и ниже.</div></div>' +
      '<div class="card"><h2>Динамика симптомов (0–10)</h2><table class="tbl"><thead><tr><th>Показатель</th><th>Среднее</th><th>Максимум</th><th>Замеров</th></tr></thead><tbody>' +
      symRow('Колени до', S.knees_before) + symRow('Колени после', S.knees_after) +
      symRow('Пах до игры', S.groin_before) + symRow('Пах во время', S.groin_during) + symRow('Пах после', S.groin_after) +
      symRow('Спина', S.back) + symRow('Отёчность', S.swelling) +
      '</tbody></table>' +
      (S.swelling_by_time.length ? '<div class="muted small">Отёчность по времени суток: ' + S.swelling_by_time.map(function (t) { return esc(t.time) + ' — ' + t.avg + ' (n=' + t.n + ')'; }).join('; ') + '</div>' : '') +
      '</div>' +
      '<div class="card"><h2>Аллергия: заметки</h2><ul class="list">' + allerg + '</ul></div>' +
      '<div class="card"><h2>Рекомендации по замене (симптом > 5/10)</h2><ul class="list">' + recs + '</ul></div>' +
      '<div class="warn">' + esc(rep.doctor_warning) + '</div>' +
      '<div class="card"><h2>Экспорт</h2><div class="row2"><button class="btn btn-ghost" data-act="exportJson">Экспорт JSON</button><button class="btn btn-ghost" data-act="exportCsv">Экспорт CSV</button></div>' +
      '<button class="btn btn-ghost" data-act="exportReport">Отчёт за период (JSON)</button></div>' +
      '</div>';
  }

  // ================= ПИТАНИЕ =================
  async function screenNutrition() {
    var today = L.iso(new Date());
    var list = DB.listNutrition(10);
    var hints = L.nutritionHints(P);
    var rows = list.map(function (n) {
      return '<tr><td>' + L.fmtDate(n.date) + '</td><td>' + (n.water_ml == null ? '—' : n.water_ml) + '</td><td>' + (n.protein_g == null ? '—' : n.protein_g) + '</td><td>' + esc(n.salt_level || '—') + '</td><td>' + (n.wellbeing == null ? '—' : n.wellbeing) + '</td><td>' + esc(n.allergy_note || '') + '</td><td><button class="x" data-act="delnutr" data-id="' + n.id + '">×</button></td></tr>';
    }).join('');
    return '<div class="wrap">' +
      '<header class="top"><div><h1>Питание</h1><div class="muted small">Вода, белок, соль, самочувствие, аллергия</div></div></header>' +
      '<div class="card"><h2>Запись на ' + L.fmtDate(today) + '</h2>' +
      '<div class="row2"><label>Вода, мл<input id="n_water" type="number" inputmode="numeric" placeholder="2000"></label><label>Белок, г<input id="n_protein" type="number" inputmode="numeric" placeholder="120"></label></div>' +
      '<div class="row2"><label>Соль<select id="n_salt"><option value="">—</option><option>низкая</option><option>средняя</option><option>высокая</option></select></label>' +
      '<label>Самочувствие 1–10<input id="n_well" type="number" min="1" max="10" placeholder="7"></label></div>' +
      '<label>Аллергия сегодня<textarea id="n_allergy" rows="2" placeholder="что было: чихание, зуд, отёк — и на что"></textarea></label>' +
      '<label>Заметка<textarea id="n_note" rows="2" placeholder="аппетит, соль, сон"></textarea></label>' +
      '<button class="btn btn-primary" data-act="saveNutrition">Сохранить запись</button></div>' +
      '<div class="card"><h2>Последние записи</h2>' + (list.length ? '<table class="tbl"><thead><tr><th>Дата</th><th>Вода</th><th>Белок</th><th>Соль</th><th>Сам.</th><th>Аллергия</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' : '<div class="muted small">Пока нет записей</div>') + '</div>' +
      '<div class="card"><h2>Ориентиры (образовательно, не назначение)</h2><ul class="list">' + hints.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="warn">При усилении боли или отёчности — обратитесь к врачу. Приложение не ставит диагнозы и не назначает диеты и лечение.</div>' +
      '</div>';
  }

  // ================= НАСТРОЙКИ =================
  async function screenSettings() {
    var days = [1, 2, 3, 4, 5, 6, 7];
    var sWs = L.weekStart(L.iso(new Date()));
    var sDef = L.defaultGymCount(P.mode);
    var sGym = DB.weekGymCount(sWs, sDef);
    return '<div class="wrap">' +
      '<header class="top"><div><h1>Настройки</h1></div></header>' +
      '<div class="card"><h2>Профиль</h2>' +
      '<label>Имя<input id="s_name" value="' + esc(P.name || '') + '"></label>' +
      '<div class="row2"><label>Возраст<input id="s_age" type="number" value="' + (P.age || '') + '"></label><label>Вес, кг<input id="s_weight" type="number" step="0.1" value="' + (P.weight_kg || '') + '"></label></div>' +
      '<label>Аллергии<textarea id="s_allergies" rows="2">' + esc(P.allergies || '') + '</textarea></label>' +
      '<label>Ограничения<textarea id="s_restrictions" rows="2">' + esc(P.restrictions || '') + '</textarea></label>' +
      '<h2>Режим недели</h2><div class="mode-row">' +
      '<button type="button" class="mode' + (P.mode === 'A' ? ' on' : '') + '" data-act="smode" data-mode="A"><b>Режим A</b><span>2 зала + футбол 2 раза</span></button>' +
      '<button type="button" class="mode' + (P.mode === 'B' ? ' on' : '') + '" data-act="smode" data-mode="B"><b>Режим B</b><span>3 зала, без футбола</span></button></div>' +
      '<div id="s_football_box" class="' + (P.mode === 'A' ? '' : 'hidden') + '"><div class="muted small" style="margin:10px 0 6px">Дни футбола</div>' +
      '<div class="chips" id="s_days">' + days.map(function (d) { return '<button type="button" class="chip' + ((P.football_days || []).indexOf(d) >= 0 ? ' on' : '') + '" data-act="schip" data-dow="' + d + '">' + L.DOW_RU[d - 1] + '</button>'; }).join('') + '</div>' +
      '<label class="check"><input type="checkbox" id="s_hard"' + (P.hard_after_football ? ' checked' : '') + '> Зал не ставить на день футбола и на следующий день после «тяжело»</label>' +
      '</div>' +
      '<button class="btn btn-primary" data-act="saveProfile">Сохранить настройки</button></div>' +
      '<div class="card"><h2>Тренировок в зале на неделе</h2>' +
      '<div class="muted small" id="s_gym_now">Сейчас ' + sGym + ' · режим ' + esc(P.mode) + ' → ' + sDef + '</div>' +
      '<div class="chips">' + [1, 2, 3, 4].map(function (n) { return '<button type="button" class="chip' + (n === sGym ? ' on' : '') + '" data-act="weekgym" data-n="' + n + '">' + n + '</button>'; }).join('') +
      '<button type="button" class="chip' + (sGym === sDef ? ' on' : '') + '" data-act="weekgym" data-n="' + sDef + '">как в режиме</button></div>' +
      '<p class="muted small">Можно 3 зала в одну неделю и 2 в следующую — меняйте когда угодно, выбор переносится на следующие недели. История тренировок, рекорды и месячный отчёт не теряются и не пересчитываются.</p></div>' +
      '<div class="card"><h2>Данные</h2>' +
      '<div class="row2"><button class="btn btn-ghost" data-act="exportJson">Экспорт JSON</button><button class="btn btn-ghost" data-act="exportCsv">Экспорт CSV</button></div>' +
      '<label class="btn btn-ghost upload">Импорт JSON<input type="file" id="import_file" accept=".json" class="hidden"></label>' +
      '<button class="btn btn-ghost" data-act="demo">Загрузить демо-данные (4 недели)</button>' +
      '<button class="btn btn-danger small-btn" data-act="wipe">Очистить все данные</button>' +
      '<p class="muted small">Всё хранится локально: SQLite-файл лежит в браузере (IndexedDB), на сервер ничего не уходит. Экспорт JSON/CSV — ваша резервная копия.</p></div>' +
      '<div class="card"><h2>О приложении</h2><p class="muted small">GymLog 40+ · MVP 1.0 · PWA без бэкенда. Приседания и упражнения, провоцирующие боль в коленях, паху и спине, исключены. Материалы носят образовательный характер — это не медицинская рекомендация и не диагноз. При усилении боли или отёчности обратитесь к врачу.</p></div>' +
      '</div>';
  }

  // ================= ЭКСПОРТ =================
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function buildCsv(data) { return L.buildCsv(data); }

  // ================= СОБЫТИЯ =================
  async function onClick(e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.dataset.act;
    try {
      if (act === 'mode' || act === 'smode') {
        var box = t.closest('.mode-row');
        box.querySelectorAll('.mode').forEach(function (b) { b.classList.remove('on'); });
        t.classList.add('on');
        var fb = document.getElementById(act === 'mode' ? 'ob_football_box' : 's_football_box');
        if (fb) fb.classList.toggle('hidden', t.dataset.mode !== 'A');
      }
      else if (act === 'chip' || act === 'schip') { t.classList.toggle('on'); }
      else if (act === 'pickday') { pickDate = t.dataset.date; render(); }
      else if (act === 'closesheet') {
        if (t.classList.contains('sheet-back') && e.target !== t) return;
        pickDate = null; render();
      }
      else if (act === 'setday') {
        var dDay = t.dataset.date, dKind = t.dataset.kind;
        if (dKind === 'auto') { await DB.clearDayPlan(dDay); toast(L.fmtDate(dDay) + ' — как в плане'); }
        else {
          await DB.setDayPlan(dDay, dKind);
          var kLbl = (L.DAY_KINDS.filter(function (k) { return k.kind === dKind; })[0] || {}).label || dKind;
          toast(L.fmtDate(dDay) + ' — ' + kLbl);
        }
        pickDate = null; render();
      }
      else if (act === 'weekgym') {
        var wsG = L.weekStart(L.iso(new Date()));
        await DB.setWeekGyms(wsG, Number(t.dataset.n));
        var nowG = DB.weekGymCount(wsG, L.defaultGymCount(P.mode));
        toast('Зал на этой неделе: ' + nowG + '. История сохранена.');
        render();
      }
      else if (act === 'ob_save') {
        var mode = document.querySelector('.mode.on') && document.querySelector('.mode.on').dataset.mode || 'A';
        var fdays = [].slice.call(document.querySelectorAll('#ob_days .chip.on')).map(function (c) { return Number(c.dataset.dow); });
        var p = {
          name: document.getElementById('ob_name').value.trim(), age: num(document.getElementById('ob_age').value),
          weight_kg: num(document.getElementById('ob_weight').value), height_cm: num(document.getElementById('ob_height').value),
          sex: document.getElementById('ob_sex').value, allergies: document.getElementById('ob_allergies').value.trim(),
          restrictions: document.getElementById('ob_restrictions').value.trim(), mode: mode, football_days: mode === 'A' ? fdays : [],
          hard_after_football: document.getElementById('ob_hard').checked
        };
        P = await DB.saveProfile(p); P = await DB.getProfile();
        toast('Профиль сохранён'); go('#/home');
      }
      else if (act === 'start') {
        var date = t.dataset.date, type = t.dataset.type;
        var tpl = t.dataset.tpl;
        if (type === 'gym') tpl = L.gymTemplateByIndex(await DB.countGymBefore(date));
        if (!tpl) tpl = type === 'football' ? 'FOOTBALL' : type === 'home' ? 'HOME' : 'CARDIO';
        var id = await DB.createWorkout({ date: date, type: type, focus: L.templateTitle(tpl), template: tpl });
        go('#/workout/' + id);
      }
      else if (act === 'addset') {
        var card = t.closest('.ex');
        var wi = card.querySelector('[data-f="weight"]').value, re = card.querySelector('[data-f="reps"]').value, rp = card.querySelector('[data-f="rpe"]').value;
        if (re === '') { toast('Укажите повторы'); return; }
        var wid = Number(t.dataset.wid), code = t.dataset.code;
        var cur = DB._raw('SELECT COUNT(*) AS n FROM sets WHERE workout_id=? AND exercise_id=(SELECT id FROM exercises WHERE code=?)', [wid, code])[0].n;
        await DB.addSet(wid, code, cur + 1, wi === '' ? 0 : Number(wi), Number(re), rp === '' ? null : Number(rp));
        toast('Подход сохранён'); render();
      }
      else if (act === 'delset') { await DB.deleteSet(Number(t.dataset.id)); toast('Подход удалён'); render(); }
      else if (act === 'saveSym') {
        var form = t.closest('.symform');
        var o = { workout_id: Number(t.dataset.wid), date: t.dataset.date, phase: t.dataset.phase };
        form.querySelectorAll('[data-sym]').forEach(function (el) { o[el.dataset.sym] = el.value; });
        await DB.saveSymptom(o);
        toast('Симптомы сохранены'); render();
      }
      else if (act === 'saveFootball') {
        var hid = Number(t.dataset.wid);
        await DB.updateWorkout(hid, { hard_after: document.getElementById('w_hard').checked ? 1 : 0, feel_after_football: num(document.getElementById('w_feel').value) });
        toast('Самочувствие сохранено'); render();
      }
      else if (act === 'saveNote') {
        await DB.updateWorkout(Number(t.dataset.wid), { note: document.getElementById('w_note').value });
        toast('Заметка сохранена');
      }
      else if (act === 'finish') {
        var fid = Number(t.dataset.wid);
        var dur = num(document.getElementById('w_dur').value);
        await DB.updateWorkout(fid, { status: 'done', duration_min: dur, note: document.getElementById('w_note').value });
        toast('Тренировка завершена'); go('#/home');
      }
      else if (act === 'delworkout') {
        if (!confirm('Удалить тренировку и все её подходы?')) return;
        await DB.deleteWorkout(Number(t.dataset.wid)); toast('Удалено'); go('#/diary');
      }
      else if (act === 'sub') {
        var scode = t.dataset.code, swid = Number(t.dataset.wid);
        var ex = EX[scode];
        var subs = L.EXERCISES_PLAIN().filter(function (e) { return e.code !== scode && (e.code === ex.sub || e.group_name === ex.group_name); });
        var names = subs.map(function (e, i) { return (i + 1) + '. ' + e.name; }).join('\n');
        var ans = prompt('Заменить «' + ex.name + '» на:\n' + names + '\n\nВведите номер (или отмена — оставить):');
        if (!ans) return;
        var pick = subs[Number(ans) - 1];
        if (!pick) { toast('Нет такого номера'); return; }
        var w = DB.getWorkout(swid);
        var rep = w.replaced || {};
        rep[scode] = pick.code;
        await DB.updateWorkout(swid, { replaced: JSON.stringify(rep) });
        toast('Заменено на: ' + pick.name); render();
      }
      else if (act === 'timer') { startTimer(); }
      else if (act === 'dfilter') {
        document.querySelectorAll('#diary_filters .chip').forEach(function (c) { c.classList.remove('on'); });
        t.classList.add('on');
        var tp = t.dataset.type;
        document.querySelectorAll('#diary_list .wrow').forEach(function (r) { r.style.display = (!tp || r.dataset.type === tp) ? '' : 'none'; });
      }
      else if (act === 'period') { repPeriod = t.dataset.p; render(); }
      else if (act === 'saveNutrition') {
        await DB.saveNutrition({
          date: L.iso(new Date()), water_ml: num(document.getElementById('n_water').value), protein_g: num(document.getElementById('n_protein').value),
          salt_level: document.getElementById('n_salt').value, wellbeing: num(document.getElementById('n_well').value),
          allergy_note: document.getElementById('n_allergy').value.trim(), note: document.getElementById('n_note').value.trim()
        });
        toast('Запись сохранена'); render();
      }
      else if (act === 'delnutr') { await DB.deleteNutrition(Number(t.dataset.id)); render(); }
      else if (act === 'saveProfile') {
        var sm = document.querySelector('.mode.on') && document.querySelector('.mode.on').dataset.mode || 'A';
        var sd = [].slice.call(document.querySelectorAll('#s_days .chip.on')).map(function (c) { return Number(c.dataset.dow); });
        await DB.saveProfile({
          name: document.getElementById('s_name').value.trim(), age: num(document.getElementById('s_age').value), weight_kg: num(document.getElementById('s_weight').value),
          height_cm: P.height_cm, sex: P.sex, allergies: document.getElementById('s_allergies').value.trim(), restrictions: document.getElementById('s_restrictions').value.trim(),
          mode: sm, football_days: sm === 'A' ? sd : (P.football_days || []), hard_after_football: document.getElementById('s_hard').checked
        });
        P = await DB.getProfile(); toast('Настройки сохранены'); render();
      }
      else if (act === 'exportJson') {
        var data = DB.exportData();
        download('gymlog_export.json', JSON.stringify(data, null, 2), 'application/json');
        toast('Экспорт JSON: файл скачан');
      }
      else if (act === 'exportCsv') {
        var c = buildCsv(DB.exportData());
        download('gymlog_sets.csv', c.sets, 'text/csv;charset=utf-8');
        download('gymlog_workouts.csv', c.workouts, 'text/csv;charset=utf-8');
        download('gymlog_symptoms.csv', c.symptoms, 'text/csv;charset=utf-8');
        download('gymlog_nutrition.csv', c.nutrition, 'text/csv;charset=utf-8');
        toast('Экспорт CSV: 4 файла скачаны');
      }
      else if (act === 'exportReport') {
        var todayIso = L.iso(new Date());
        var frm = repPeriod === '30d' ? L.addDays(todayIso, -29) : L.monthStart(repPeriod + '-01');
        var toD = repPeriod === '30d' ? todayIso : (L.monthEnd(frm) > todayIso ? todayIso : L.monthEnd(frm));
        var rpt = L.buildReport(DB.exportData(), frm, toD);
        download('gymlog_report.json', JSON.stringify(rpt, null, 2), 'application/json');
        toast('Отчёт за период скачан');
      }
      else if (act === 'demo') {
        if (!confirm('Загрузить демо-данные? Текущие данные будут заменены.')) return;
        var demo = L.buildDemoData(L.iso(new Date()));
        await DB.importData(demo);
        P = await DB.getProfile();
        toast('Демо-данные загружены'); go('#/home');
      }
      else if (act === 'wipe') {
        if (!confirm('Удалить ВСЕ данные без возможности восстановления?')) return;
        await DB.wipe(); P = await DB.getProfile();
        toast('Данные очищены'); go(P ? '#/home' : '#/onboarding');
      }
    } catch (err) {
      console.error(err); toast('Ошибка: ' + err.message);
    }
  }

  function startTimer() {
    var bar = document.getElementById('timerbar'), txt = document.getElementById('timertext'), btn = bar.querySelector('[data-act="timer"]');
    if (rTimer) { clearInterval(rTimer); rTimer = null; btn.textContent = 'Старт'; txt.textContent = 'Таймер отдыха: 90 с'; return; }
    var left = 90;
    btn.textContent = 'Стоп';
    function tick() {
      txt.textContent = 'Отдых: ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      if (left <= 0) { clearInterval(rTimer); rTimer = null; txt.textContent = 'Отдых закончен — следующий подход'; btn.textContent = 'Старт'; if (navigator.vibrate) navigator.vibrate(200); return; }
      left--;
    }
    tick(); rTimer = setInterval(tick, 1000);
  }

  // ================= РОУТЕР =================
  function navHtml(active) {
    var items = [['home', 'Главная'], ['diary', 'Дневник'], ['progress', 'Прогресс'], ['nutrition', 'Питание'], ['settings', 'Настройки']];
    return items.map(function (it) { return '<a href="#/' + it[0] + '" class="' + (active === it[0] ? 'on' : '') + '">' + it[1] + '</a>'; }).join('');
  }

  async function render() {
    try {
      if (!P) P = await DB.getProfile();
      var h = location.hash.replace(/^#\/?/, '');
      var parts = h.split('/');
      var name = parts[0] || (P ? 'home' : 'onboarding');
      if (!P && name !== 'onboarding') { location.hash = '#/onboarding'; return; }
      if (P && name === 'onboarding') { location.hash = '#/home'; return; }
      var out, nav = true;
      if (name === 'onboarding') { out = screenOnboarding(); nav = false; }
      else if (name === 'home') out = await screenHome();
      else if (name === 'workout') { out = await screenWorkout(parts[1]); nav = false; }
      else if (name === 'diary') out = await screenDiary();
      else if (name === 'progress') out = await screenProgress();
      else if (name === 'nutrition') out = await screenNutrition();
      else if (name === 'settings') out = await screenSettings();
      else out = '<div class="wrap"><div class="card">Страница не найдена. <a href="#/home">На главную</a></div></div>';
      appEl.innerHTML = out;
      navEl.innerHTML = nav ? navHtml(name) : '';
      navEl.classList.toggle('hidden', !nav);
      window.scrollTo(0, 0);
      if (name === 'diary') {
        var sel = document.getElementById('hist_ex');
        if (sel) { sel.onchange = function () { fillHistory(sel.value); }; fillHistory(sel.value); }
      }
    } catch (err) {
      console.error(err);
      appEl.innerHTML = '<div class="wrap"><div class="card"><h2>Что-то пошло не так</h2><p class="muted">' + esc(err.message || String(err)) + '</p><p class="muted small">Если приложение открыто как файл (file://), запустите его через локальный сервер: python serve.py — подробности в README.</p></div></div>';
    }
  }

  async function boot() {
    appEl = document.getElementById('app'); navEl = document.getElementById('tabbar'); toastEl = document.getElementById('toast');
    document.addEventListener('click', onClick);
    document.addEventListener('change', async function (e) {
      if (e.target && e.target.id === 'import_file' && e.target.files && e.target.files[0]) {
        try {
          var txt = await e.target.files[0].text();
          await DB.importData(JSON.parse(txt));
          P = await DB.getProfile();
          toast('Импорт выполнен'); go('#/home');
        } catch (err) { toast('Не удалось импортировать: ' + err.message); }
      }
    });
    window.addEventListener('hashchange', render);
    appEl.innerHTML = '<div class="wrap"><div class="card muted">Загрузка базы данных…</div></div>';
    try {
      await DB.init();
    } catch (err) {
      appEl.innerHTML = '<div class="wrap"><div class="card"><h2>Нужен локальный сервер</h2><p class="muted">База SQLite (WebAssembly) не загрузилась: ' + esc(err.message) + '</p>' +
        '<p>Откройте папку приложения и выполните <b>python serve.py</b>, затем откройте <b>http://127.0.0.1:8080</b>. Файл по двойному клику (file://) браузер блокирует.</p></div></div>';
      return;
    }
    await render();
    if ('serviceWorker' in navigator) {
      try { navigator.serviceWorker.register('sw.js'); } catch (e) { /* офлайн-кэш не критичен */ }
    }
  }

  window.GymApp = {
    exportData: function () { return DB.exportData(); },
    report: function (from, to) { return L.buildReport(DB.exportData(), from, to); },
    csv: function () { return buildCsv(DB.exportData()); },
    render: render
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
