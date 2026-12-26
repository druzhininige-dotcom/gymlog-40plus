/* GymLog 40+ — чистая логика: планировщик недели, отчёт за месяц, подсказки.
   Работает и в браузере (window.GymLogic), и в Node (module.exports) для автотестов. */
(function (root, EX) {
  var MONTHS_RU = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  var DOW_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  // ---------- даты ----------
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(s, n) { var d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); }
  function dowISO(s) { var d = parseISO(s).getDay(); return d === 0 ? 7 : d; } // Пн=1 … Вс=7
  function weekStart(s) { return addDays(s, -(dowISO(s) - 1)); }
  function fmtDate(s) { var d = parseISO(s); return d.getDate() + ' ' + MONTHS_RU[d.getMonth()]; }
  function monthStart(s) { return s.slice(0, 8) + '01'; }
  function monthEnd(s) { var d = parseISO(monthStart(s)); d.setMonth(d.getMonth() + 1); d.setDate(0); return iso(d); }

  // ---------- шаблоны тренировок ----------
  // Приседаний нет ни в одном шаблоне. 10–12 упражнений на тренировку в зале.
  var TEMPLATES = {
    A: { title: 'Зал A · Верх тела + кор', type: 'gym', items: ['db_press', 'bench_dips', 'lat_pulldown', 'band_row', 'band_fly', 'db_shoulder_press', 'lateral_raise', 'pallof', 'bird_dog', 'plank', 'side_plank', 'glute_bridge'] },
    B: { title: 'Зал B · Ноги + кор', type: 'gym', items: ['leg_press_limited', 'leg_ext', 'leg_curl', 'glute_bridge_band', 'hip_abduction_band', 'lat_pulldown', 'db_press', 'bench_dips', 'pallof', 'plank', 'bird_dog', 'side_plank'] },
    C: { title: 'Зал C · Всё тело', type: 'gym', items: ['leg_press_limited', 'leg_ext', 'leg_curl', 'glute_bridge_band', 'hip_abduction_band', 'db_press', 'lat_pulldown', 'band_row', 'lateral_raise', 'bird_dog', 'plank', 'pallof'] },
    HOME: { title: 'Дом · резинки и кор', type: 'home', items: ['band_row', 'band_fly', 'hip_abduction_band', 'glute_bridge_band', 'bench_dips', 'bird_dog', 'plank', 'side_plank', 'mobility', 'walk'] },
    FOOTBALL: { title: 'Футбол', type: 'football', items: ['mobility', 'football'] },
    CARDIO: { title: 'Кардио', type: 'cardio', items: ['walk', 'bike', 'elliptical'] }
  };
  var GYM_ORDER = ['A', 'B', 'C'];

  function templateItems(key) { var t = TEMPLATES[key]; return t ? t.items.slice() : []; }
  function templateTitle(key) { return TEMPLATES[key] ? TEMPLATES[key].title : key; }

  // ---------- планировщик недели ----------
  // opts: { weekStart: 'YYYY-MM-DD' (понедельник), mode: 'A'|'B', footballDays: [1..7],
  //         hardAfterDates: ['YYYY-MM-DD' ...] — даты футбола, после которых отмечено «тяжело» }
  // Правило: зал НЕ ставится на день футбола и на следующий день после футбола с «тяжело».
  // сколько залов в неделю по умолчанию: режим A — 2, режим B — 3
  function defaultGymCount(mode) { return mode === 'B' ? 3 : 2; }

  // сколько залов в конкретной неделе: явная настройка этой недели, иначе последняя
  // выбранная ранее (переносится на следующие недели), иначе режим.
  // plans: [{ week_start: 'YYYY-MM-DD', gym_count: N }, ...]
  function weekGymCountFrom(plans, weekStartIso, defaultCount) {
    var ws = weekStart(weekStartIso);
    var exact = null, prev = null;
    (plans || []).forEach(function (r) {
      if (!r || !r.week_start) return;
      var k = weekStart(r.week_start);
      if (k === ws) exact = Number(r.gym_count);
      else if (k < ws && (!prev || k > prev.k)) prev = { k: k, n: Number(r.gym_count) };
    });
    var n = exact != null ? exact : (prev ? prev.n : defaultCount);
    if (isNaN(n) || n == null) n = defaultCount;
    return Math.max(1, Math.min(6, Math.round(n)));
  }

  // ручная сетка дней: пользователь сам выбирает, что в какой день
  var DAY_KINDS = [
    { kind: 'football', label: 'Футбол', title: 'Футбол', template: 'FOOTBALL' },
    { kind: 'gym', label: 'Тренажёрка', title: 'Зал', template: 'GYM' },
    { kind: 'cardio', label: 'Кардио', title: 'Кардио', template: 'CARDIO' },
    { kind: 'home', label: 'Дом', title: 'Дом', template: 'HOME' },
    { kind: 'rest', label: 'Отдых', title: 'Отдых', template: null }
  ];
  function applyDayOverrides(days, overrides) {
    if (!overrides) return days;
    var byKind = {};
    DAY_KINDS.forEach(function (k) { byKind[k.kind] = k; });
    days.forEach(function (d) {
      var k = overrides[d.date];
      if (!k || !byKind[k]) return;
      d.kind = k; d.title = byKind[k].title; d.template = byKind[k].template; d.reason = ''; d.manual = true;
    });
    return days;
  }

  function planWeek(opts) {
    var mode = opts.mode === 'B' ? 'B' : 'A';
    var start = weekStart(opts.weekStart);
    // ручной режим: неделя пустая, дни заполняет только сам пользователь
    if (opts.manual) {
      var manualDays = [];
      for (var mi = 0; mi < 7; mi++) {
        var mdate = addDays(start, mi), mdow = dowISO(mdate);
        manualDays.push({ date: mdate, dow: mdow, dowName: DOW_RU[mdow - 1], kind: '', title: '', template: null, reason: '' });
      }
      applyDayOverrides(manualDays, opts.overrides);
      return manualDays;
    }
    var footballDays = (opts.footballDays || []).map(Number);
    var hardNext = {};
    (opts.hardAfterDates || []).forEach(function (d) { hardNext[addDays(d, 1)] = true; });

    var days = [];
    for (var i = 0; i < 7; i++) {
      var date = addDays(start, i), dow = dowISO(date);
      var isFootball = mode === 'A' && footballDays.indexOf(dow) >= 0;
      days.push({ date: date, dow: dow, dowName: DOW_RU[dow - 1], kind: isFootball ? 'football' : 'rest', title: isFootball ? 'Футбол' : 'Отдых', template: isFootball ? 'FOOTBALL' : null, reason: '' });
    }
    // заблокированные дни (футбол + день после «тяжело»)
    var blocked = {};
    days.forEach(function (d) { if (d.kind === 'football') blocked[d.date] = 'футбол'; });
    Object.keys(hardNext).forEach(function (d) { if (!blocked[d]) blocked[d] = 'тяжело после футбола'; });
    days.forEach(function (d) {
      if (d.kind === 'rest' && blocked[d.date]) d.reason = blocked[d.date] === 'футбол' ? 'день футбола — зал не ставим' : 'тяжело после футбола — день без зала';
    });

    var need = defaultGymCount(mode);
    if (opts.gymCount != null && opts.gymCount !== '' && !isNaN(Number(opts.gymCount))) {
      need = Math.max(1, Math.min(6, Math.round(Number(opts.gymCount))));
    }
    var prefOrder = mode === 'A' ? [1, 3, 5, 2, 4, 6, 7] : [1, 3, 5, 2, 4, 6, 7]; // Пн/Ср/Пт, затем остальные
    var candidates = days.filter(function (d) { return !blocked[d.date]; });
    candidates.sort(function (a, b) { return prefOrder.indexOf(a.dow) - prefOrder.indexOf(b.dow); });

    var footballDates = days.filter(function (d) { return d.kind === 'football'; }).map(function (d) { return d.date; });
    function nearFootball(d) { return footballDates.some(function (f) { return Math.abs(parseISO(f) - parseISO(d)) === 86400000; }); }
    function nearPicked(d, picked) { return picked.some(function (p) { return Math.abs((parseISO(p.date) - parseISO(d)) / 86400000) === 1; }); }

    var picked = [];
    var passes = [
      function (d) { return !nearFootball(d) && !nearPicked(d, picked); },
      function (d) { return !nearPicked(d, picked); },
      function (d) { return true; }
    ];
    passes.forEach(function (okFn) {
      candidates.forEach(function (d) {
        if (picked.length >= need) return;
        if (picked.indexOf(d) >= 0) return;
        if (okFn(d)) picked.push(d);
      });
    });

    // если зал не влез из-за плотного футбола — помечаем причину у лучших заблокированных дней
    var leftover = need - picked.length;
    if (leftover > 0) {
      days.filter(function (d) { return blocked[d.date] && d.kind === 'rest'; }).slice(0, leftover).forEach(function (d) {
        d.reason = 'перенос: ' + (blocked[d.date] === 'футбол' ? 'день футбола' : 'тяжело после футбола');
      });
    }

    picked.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    picked.forEach(function (d) { d.kind = 'gym'; d.title = 'Зал'; d.template = 'GYM'; d.reason = ''; });

    // день «тяжело после футбола» без футбола — помечаем, чтобы было видно почему нет зала
    days.forEach(function (d) {
      if (d.kind === 'rest' && blocked[d.date] && !d.reason) d.reason = 'перенос: ' + (blocked[d.date] === 'футбол' ? 'футбол' : 'тяжело после футбола');
    });
    applyDayOverrides(days, opts.overrides);
    return days;
  }

  // индекс шаблона зала по счётчику уже проведённых залов (ротация A→B→C)
  function gymTemplateByIndex(i) { return GYM_ORDER[((i % 3) + 3) % 3]; }

  // ---------- отчёт за месяц ----------
  function e1rm(s) { return s.weight > 0 ? s.weight * (1 + s.reps / 30) : s.reps; }
  function r1(x) { return x == null ? null : Math.round(x * 10) / 10; }
  function mean(a) { return a.reduce(function (s, x) { return s + x; }, 0) / a.length; }

  function stat(vals) {
    var v = vals.filter(function (x) { return x !== null && x !== undefined && x !== ''; }).map(Number);
    if (!v.length) return { n: 0, avg: null, max: null };
    return { n: v.length, avg: r1(mean(v)), max: Math.max.apply(null, v) };
  }

  // data — формат export.json; from/to — ISO-даты включительно
  function buildReport(data, from, to) {
    var exByCode = {};
    (data.exercises || []).forEach(function (e) { exByCode[e.code] = e; });
    var workouts = (data.workouts || []).filter(function (w) { return w.date >= from && w.date <= to && w.status !== 'planned'; });

    var rpeSum = 0, rpeN = 0, volume = 0, setsCount = 0, byCode = {};
    workouts.forEach(function (w) {
      (w.sets || []).forEach(function (s) {
        setsCount++;
        if (s.weight > 0) volume += s.weight * s.reps;
        if (s.rpe !== null && s.rpe !== undefined && s.rpe !== '') { rpeSum += Number(s.rpe); rpeN++; }
        var b = e1rm(s);
        var m = byCode[s.exercise_code] || (byCode[s.exercise_code] = {});
        if (m[w.date] === undefined || b > m[w.date]) m[w.date] = b;
      });
    });

    var rows = Object.keys(byCode).map(function (code) {
      var dates = Object.keys(byCode[code]).sort();
      var vals = dates.map(function (d) { return byCode[code][d]; });
      var n = dates.length;
      var first = mean(vals.slice(0, Math.min(2, n)));
      var last = mean(vals.slice(-Math.min(2, n)));
      var delta = n >= 1 && first > 0 ? (last - first) / first * 100 : null;
      var status = 'мало данных';
      if (n >= 3) status = delta >= 3 ? 'прогресс' : (delta <= -3 ? 'регресс' : 'плато');
      var ex = exByCode[code] || {};
      return { code: code, name: ex.name || code, group: ex.group_name || '', sessions: n, first: r1(first), last: r1(last), delta_pct: delta == null ? null : r1(delta), status: status };
    }).sort(function (a, b) { return b.sessions - a.sessions || a.name.localeCompare(b.name, 'ru'); });

    var sym = (data.symptoms || []).filter(function (s) { return s.date >= from && s.date <= to; });
    function phaseVals(phase, field) { return sym.filter(function (s) { return s.phase === phase; }).map(function (s) { return s[field]; }); }
    var swellingRows = sym.filter(function (s) { return s.swelling !== null && s.swelling !== undefined && s.swelling !== ''; });
    var byTime = {};
    swellingRows.forEach(function (s) {
      var t = s.swelling_time || 'не указано';
      (byTime[t] = byTime[t] || []).push(Number(s.swelling));
    });
    var swellingByTime = Object.keys(byTime).map(function (t) { return { time: t, n: byTime[t].length, avg: r1(mean(byTime[t])), max: Math.max.apply(null, byTime[t]) }; });

    var allergyNotes = (data.symptoms || []).filter(function (s) { return s.date >= from && s.date <= to && s.allergy_note && s.allergy_note.trim(); })
      .map(function (s) { return { date: s.date, text: s.allergy_note.trim() }; });

    var report = {
      from: from, to: to,
      workouts: workouts.length,
      sets: setsCount,
      volume_kg: Math.round(volume),
      avg_rpe: rpeN ? r1(rpeSum / rpeN) : null,
      exercises: rows,
      symptoms: {
        knees_before: stat(phaseVals('before', 'knees')),
        knees_after: stat(phaseVals('after', 'knees')),
        groin_before: stat(phaseVals('before', 'groin')),
        groin_during: stat(phaseVals('during', 'groin')),
        groin_after: stat(phaseVals('after', 'groin')),
        back: stat(sym.map(function (s) { return s.back; })),
        swelling: stat(sym.map(function (s) { return s.swelling; })),
        swelling_by_time: swellingByTime
      },
      allergy_notes: allergyNotes
    };
    report.recommendations = recommendations(report, workouts, exByCode);
    report.doctor_warning = 'Материал образовательный, не медицинская рекомендация и не диагноз. При усилении боли или отёчности прекратите упражнение и обратитесь к врачу.';
    return report;
  }

  // Рекомендации по замене упражнений при симптоме > 5/10
  function recommendations(rep, workouts, exByCode) {
    var out = [];
    var S = rep.symptoms;
    function add(text) { out.push(text); }
    var sym = rep._sym || [];

    if (S.knees_after.n && (S.knees_after.avg >= 5 || S.knees_after.max >= 6)) {
      add('Колени после тренировки в среднем ' + S.knees_after.avg + '/10 (максимум ' + S.knees_after.max + '). Уберите нагрузку на колени: «Жим ногами (ограниченная амплитуда)» и «Разгибание ног» → «Ягодичный мост с резинкой», «Отведения ног с резинкой», «Сгибание ног» с лёгким весом. Если боль не стихает 3–4 дня или усиливается — к врачу.');
    }
    if ((S.groin_after.n && (S.groin_after.avg >= 5 || S.groin_after.max >= 6)) || (S.groin_during.n && S.groin_during.max >= 6)) {
      add('Пах после/во время футбола ' + (S.groin_after.max !== null ? S.groin_after.max : S.groin_during.max) + '/10. На 1–2 недели уберите «Отведения ног с резинкой» и «Тягу резинки к поясу» → «Ягодичный мост», уменьшите объём бега; футбол — по самочувствию, без рывков. Боль в паху, которая не проходит или отдаёт в яичко/живот — к врачу.');
    }
    if (S.back.n && (S.back.avg >= 5 || S.back.max >= 6)) {
      add('Спина: средний дискомфорт ' + S.back.avg + '/10 (максимум ' + S.back.max + '). Оставьте только мягкие упражнения на кор («Bird-dog», «Планка»), уберите осевую нагрузку и «Жим гантелей сидя» → «Разведения с резинкой». Усиление боли или онемение в ноге — к врачу.');
    }
    if (S.swelling.n && (S.swelling.avg >= 6 || S.swelling.max >= 7)) {
      add('Отёчность в среднем ' + S.swelling.avg + '/10 (максимум ' + S.swelling.max + '). Проверьте соль и воду в дневнике питания, отметьте время суток, когда сильнее. Если отёчность нарастает — к врачу.');
    }
    if (!out.length) add('Симптомы в пределах 5/10: программу можно продолжать без замен. Следите за коленями (после), пахом (после футбола) и спиной.');
    return out;
  }

  // ---------- питание: образовательные подсказки с учётом аллергий ----------
  var ALLERGY_MAP = [
    { keys: ['молок', 'молоч', 'лактоз', 'творог', 'сыр'], label: 'молочные продукты', hint: 'молочные продукты (молоко, творог, сыр) — источники белка, но при вашей аллергии их не предлагаем: смотрите на мясо, рыбу (если нет аллергии), яйца (если переносите), бобовые.' },
    { keys: ['глютен', 'пшениц', 'хлеб'], label: 'глютен', hint: 'глютен: хлеб/макароны/выпечку заменяем на гречку, рис, картофель, кукурузу.' },
    { keys: ['орех', 'арахис'], label: 'орехи', hint: 'орехи и арахис исключаем полностью, включая пасты и «следы орехов» на упаковке.' },
    { keys: ['яйц'], label: 'яйца', hint: 'яйца исключаем, белок добираем мясом, рыбой, бобовыми.' },
    { keys: ['рыб', 'морепрод'], label: 'рыба и морепродукты', hint: 'рыбу и морепродукты исключаем, белок — мясо, птица, бобовые.' },
    { keys: ['цитрус', 'апельсин', 'лимон'], label: 'цитрусовые', hint: 'цитрусовые исключаем, витамин C — из сезонных овощей и зелени.' },
    { keys: ['пыльц', 'поллин'], label: 'пыльца', hint: 'пыльца: возможна перекрёстная реакция на косточковые (яблоки, персики) и орехи — записывайте реакцию в заметках.' },
    { keys: ['глютен', 'молок'], label: '', hint: '' }
  ];

  function nutritionHints(profile, today) {
    var w = Number(profile && profile.weight_kg) || 100;
    var allergy = String((profile && profile.allergies) || '').toLowerCase();
    var hints = [];
    hints.push('Вода: ориентир ' + Math.round(w * 30) + ' мл в сутки (≈30 мл на кг веса) — это справочная цифра, а не назначение. Отёчность и соль удобно сверять по дневнику.');
    hints.push('Белок: справочный диапазон ' + Math.round(w * 1.2) + '–' + Math.round(w * 1.6) + ' г в сутки (1,2–1,6 г на кг). Как распределить — вопрос привычки; при болезнях почек сначала советуйтесь с врачом.');
    hints.push('Соль: если отёчность растёт, посмотрите на солёные продукты, соусы, колбасы и фастфуд — часто соль приходит оттуда, а не из солонки.');
    hints.push('Отёчность: отмечайте время суток, когда она сильнее (утро/вечер) — по дневнику видно, связано ли это с солью, тренировками или недосыпом.');
    var matched = [];
    ALLERGY_MAP.forEach(function (m) {
      if (!m.hint) return;
      var hit = m.keys.some(function (k) { return allergy.indexOf(k) >= 0; });
      if (hit && m.label) matched.push(m);
    });
    matched.forEach(function (m) { hints.push('Ваша аллергия учтена: ' + m.hint); });
    if (!matched.length) hints.push('Аллергии в профиле не указаны — если они есть, добавьте их в настройках, подсказки по питанию подстроятся.');
    hints.push('Никаких диет и диагнозов здесь нет: это дневник наблюдений. При усилении боли или отёчности — обратитесь к врачу.');
    return hints;
  }

  // ---------- демо-данные (4 недели) ----------
  function buildDemoData(todayIso) {
    var today = todayIso || iso(new Date());
    var profile = {
      name: 'Артём', age: 40, weight_kg: 100, height_cm: 180, sex: 'м',
      allergies: 'пыльца (сезонно), молочный белок',
      restrictions: 'приседания исключены (спина, колени); пах — при боли замена упражнения',
      mode: 'A', football_days: [2, 6], hard_after_football: 1,
      created_at: addDays(today, -28) + 'T09:00:00+10:00'
    };
    var start = weekStart(addDays(today, -27));
    var lastWeek = Math.floor((parseISO(today) - parseISO(start)) / (7 * 86400000)); // неделя, в которую попадает «сегодня»
    var workouts = [], symptoms = [], nutrition = [], notes = [];
    var gymIdx = 0, wid = 0;
    var gymPlan = { db_press: { w: [20, 22.5, 25, 27.5, 30], reps: 10 }, lat_pulldown: { w: [45, 47.5, 50, 52.5, 55], reps: 12 }, leg_press_limited: { w: [90, 95, 100, 105, 110], reps: 12 }, leg_ext: { w: [30, 28.5, 27, 25.5, 24], reps: 14 }, band_row: { reps: 14 } };

    for (var i = 0; addDays(start, i) <= today; i++) {
      var d = addDays(start, i);
      var dow = dowISO(d);
      var week = Math.floor(i / 7);
      // футбол: вторник и суббота; суббота последней недели — «тяжёлая» (пах 7/10 после)
      if (dow === 2 || dow === 6) {
        if (dow === 6 && week === lastWeek) {
          // тяжёлый футбол: пах 7 после
        } else if (d < addDays(today, -27)) { continue; }
        wid++;
        var hard = (dow === 6 && week === lastWeek) ? 1 : 0;
        var gBefore = Math.max(1, 4 - Math.floor(week * 0.7)), gDuring = Math.max(2, 5 - Math.floor(week * 0.8)), gAfter = Math.max(2, 6 - Math.floor(week * 0.9));
        if (hard) { gBefore = 5; gDuring = 6; gAfter = 7; }
        workouts.push({ id: wid, date: d, type: 'football', focus: 'Футбол', template: 'FOOTBALL', status: 'done', duration_min: 70 + week * 0, note: hard ? 'Вторая половина тяжело, пах тянуло' : 'Игра в обычном темпе', feel_after_football: hard ? 8 : 4, hard_after: hard, replaced: '{}',
          sets: [{ set_no: 1, exercise_code: 'mobility', weight: 0, reps: 1, rpe: null }, { set_no: 1, exercise_code: 'football', weight: 0, reps: 1, rpe: null }] });
        symptoms.push({ date: d, workout_id: wid, phase: 'before', knees: 2, groin: gBefore, back: null, swelling: null, swelling_time: '', allergy_note: '', note: '' });
        symptoms.push({ date: d, workout_id: wid, phase: 'during', knees: null, groin: gDuring, back: null, swelling: null, swelling_time: '', allergy_note: '', note: '' });
        symptoms.push({ date: d, workout_id: wid, phase: 'after', knees: 3, groin: gAfter, back: null, swelling: 4, swelling_time: 'вечер', allergy_note: 'после улицы чихал, слезились глаза (пыльца)', note: '' });
        continue;
      }
      // зал: Пн и Ср — дни недели, свободные от футбола (Вт/Сб) и от правила «день после тяжёлого футбола»
      var isGym = (dow === 1 || dow === 3); // Пн и Ср — те же дни, что ставит planWeek для футбола Вт/Сб
      // вторая неделя демо — «плотная»: 3 зала (добавляется пятница), чтобы в истории были недели и с 3, и с 2 залами
      if (dow === 5 && week === 1) isGym = true;
      if (isGym) {
        var tpl = GYM_ORDER[gymIdx % 3]; gymIdx++;
        wid++;
        var sets = [];
        TEMPLATES[tpl].items.forEach(function (code, k) {
          var ex = EX[code];
          var plan = gymPlan[code];
          var weight = 0, reps = 12;
          if (plan) {
            if (plan.w) { weight = plan.w[Math.min(week, plan.w.length - 1)]; reps = plan.reps; }
            else { weight = 0; reps = plan.reps; }
          } else {
            // упражнения без рабочего веса: планка и боковая планка растут в секундах,
            // часть упражнений с резинкой — в повторах, остальные остаются на месте (плато)
            var secs = ex && /\d+\s*с(\s|$)/.test(ex.scheme);
            var grow = { bird_dog: 1, glute_bridge: 1, bench_dips: 1, band_fly: 1 };
            weight = 0;
            reps = secs ? (20 + Math.min(week * 5, 20)) : (grow[code] ? 12 + week : 12);
          }
          var baseRpe = 7 + (k % 3) * 0.5;
          for (var s = 1; s <= 3; s++) {
            sets.push({ set_no: s, exercise_code: code, weight: weight, reps: reps - (s - 1), rpe: Math.round((baseRpe + (s - 1) * 0.5) * 2) / 2 });
          }
        });
        workouts.push({ id: wid, date: d, type: 'gym', focus: TEMPLATES[tpl].title, template: tpl, status: 'done', duration_min: 55, note: '', feel_after_football: null, hard_after: 0, replaced: '{}', sets: sets });
        symptoms.push({ date: d, workout_id: wid, phase: 'before', knees: Math.max(1, 3 - Math.floor(week * 0.5)), groin: null, back: 2, swelling: 3, swelling_time: 'утро', allergy_note: '', note: '' });
        symptoms.push({ date: d, workout_id: wid, phase: 'after', knees: Math.max(1, 4 - Math.floor(week * 0.6)), groin: null, back: 2, swelling: 3, swelling_time: 'вечер', allergy_note: '', note: '' });
      }
      if (i % 2 === 0) {
        nutrition.push({ date: d, water_ml: 1800 + (i % 5) * 100, protein_g: 110 + (i % 4) * 10, salt_level: (i % 3 === 0) ? 'высокая' : 'средняя', wellbeing: 7, allergy_note: (dow === 2 || dow === 6) ? 'после улицы — чихание' : '', note: '' });
      }
    }
    notes.push({ date: today, workout_id: null, text: 'Спина спокойна, отёчность к вечеру меньше, чем в начале месяца.' });
    // гибкий график: вторая неделя — 3 зала, третья — снова 2 (история при этом не переписывается)
    var weekPlans = [];
    if (lastWeek >= 1) weekPlans.push({ week_start: addDays(start, 7), gym_count: 3 });
    if (lastWeek >= 2) weekPlans.push({ week_start: addDays(start, 14), gym_count: 2 });
    return { app: 'GymLog 40+', version: '1.1', exported_at: new Date().toISOString(), profile: profile, exercises: EXERCISES_PLAIN(), workouts: workouts, symptoms: symptoms, notes: notes, nutrition: nutrition, week_plans: weekPlans };
  }

  function EXERCISES_PLAIN() {
    var src = (EX && EX.EX_LIST) || root.EXERCISES || [];
    return src.map(function (e) {
      return { code: e.code, name: e.name, group_name: e.group_name, place: e.place, equipment: e.equipment, is_cardio: e.is_cardio, knee_load: e.knee, groin_load: e.groin, back_load: e.back, scheme: e.scheme, substitute: e.sub, how_to: e.how };
    });
  }

  // ---------- CSV ----------
  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function toCsv(rows) { return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n') + '\r\n'; }
  function buildCsv(data) {
    var sets = [['workout_id', 'date', 'type', 'exercise_code', 'exercise_name', 'set_no', 'weight_kg', 'reps', 'rpe']];
    var wrk = [['id', 'date', 'type', 'focus', 'status', 'duration_min', 'feel_after_football', 'hard_after', 'note']];
    var sym = [['date', 'workout_id', 'phase', 'knees', 'groin', 'back', 'swelling', 'swelling_time', 'allergy_note', 'note']];
    var nut = [['date', 'water_ml', 'protein_g', 'salt_level', 'wellbeing', 'allergy_note', 'note']];
    var nameBy = {};
    (data.exercises || []).forEach(function (e) { nameBy[e.code] = e.name; });
    (data.workouts || []).forEach(function (w) {
      wrk.push([w.id, w.date, w.type, w.focus, w.status, w.duration_min, w.feel_after_football, w.hard_after ? 1 : 0, w.note]);
      (w.sets || []).forEach(function (s) { sets.push([w.id, w.date, w.type, s.exercise_code, nameBy[s.exercise_code] || s.exercise_code, s.set_no, s.weight, s.reps, s.rpe]); });
    });
    (data.symptoms || []).forEach(function (s) { sym.push([s.date, s.workout_id, s.phase, s.knees, s.groin, s.back, s.swelling, s.swelling_time, s.allergy_note, s.note]); });
    (data.nutrition || []).forEach(function (n) { nut.push([n.date, n.water_ml, n.protein_g, n.salt_level, n.wellbeing, n.allergy_note, n.note]); });
    return { sets: toCsv(sets), workouts: toCsv(wrk), symptoms: toCsv(sym), nutrition: toCsv(nut) };
  }

  var api = {
    MONTHS_RU: MONTHS_RU, DOW_RU: DOW_RU, TEMPLATES: TEMPLATES, GYM_ORDER: GYM_ORDER,
    iso: iso, parseISO: parseISO, addDays: addDays, dowISO: dowISO, weekStart: weekStart, fmtDate: fmtDate, monthStart: monthStart, monthEnd: monthEnd,
    templateItems: templateItems, templateTitle: templateTitle, planWeek: planWeek, DAY_KINDS: DAY_KINDS, defaultGymCount: defaultGymCount, weekGymCountFrom: weekGymCountFrom, gymTemplateByIndex: gymTemplateByIndex,
    e1rm: e1rm, buildReport: buildReport, recommendations: recommendations, nutritionHints: nutritionHints, buildDemoData: buildDemoData, EXERCISES_PLAIN: EXERCISES_PLAIN, buildCsv: buildCsv
  };
  root.GymLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis,
   (typeof window !== 'undefined'
      ? { EX_LIST: window.EXERCISES, EX_BY_CODE: window.EX_BY_CODE }
      : require('./exercises.js')));
