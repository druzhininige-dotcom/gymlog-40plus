/* Автотесты чистой логики GymLog 40+: node tests/test_logic.js */
const assert = require('assert');
const L = require('../app/js/logic.js');
const { EXERCISES } = require('../app/js/exercises.js');

let passed = 0;
function t(name, fn) { fn(); passed++; console.log('  ok  ' + name); }

console.log('1. Библиотека упражнений');
t('приседаний нет (ни в названии, ни в коде)', () => {
  EXERCISES.forEach(e => {
    assert(!/присед/i.test(e.name), 'присед в названии: ' + e.name);
    assert(!/squat/i.test(e.code), 'squat в коде: ' + e.code);
  });
});
t('есть все требуемые группы и упражнения', () => {
  const codes = EXERCISES.map(e => e.code);
  ['bird_dog', 'plank', 'side_plank', 'pallof', 'lat_pulldown', 'band_row', 'glute_bridge', 'leg_press_limited', 'leg_ext', 'leg_curl', 'glute_bridge_band', 'hip_abduction_band', 'db_press', 'bench_dips', 'band_fly', 'db_shoulder_press', 'lateral_raise', 'football', 'run', 'bike', 'elliptical', 'walk', 'mobility'].forEach(c => assert(codes.includes(c), 'нет ' + c));
  const groups = new Set(EXERCISES.map(e => e.group_name));
  ['Спина и кор', 'Ноги и колени', 'Руки и плечи', 'Кардио', 'Дом и мобильность'].forEach(g => assert(groups.has(g), 'нет группы ' + g));
});
t('у каждого упражнения есть замена и техника', () => {
  EXERCISES.forEach(e => { assert(e.sub && codesHas(e.sub), 'плохая замена у ' + e.code); assert(e.how.length > 20, 'нет техники у ' + e.code); });
  function codesHas(c) { return EXERCISES.some(x => x.code === c); }
});
t('нет жёстких противопоказаний: запрещённых упражнений с высокой нагрузкой на колени много не бывает', () => {
  const kneeHigh = EXERCISES.filter(e => e.knee >= 2).map(e => e.code);
  assert.deepStrictEqual(kneeHigh.sort(), ['football', 'leg_ext', 'leg_press_limited', 'run']);
});

console.log('2. Шаблоны тренировок');
t('в зале 10–12 упражнений в каждом шаблоне', () => {
  ['A', 'B', 'C'].forEach(k => {
    const n = L.TEMPLATES[k].items.length;
    assert(n >= 10 && n <= 12, k + ': ' + n);
    assert.strictEqual(new Set(L.TEMPLATES[k].items).size, n, 'дубли в ' + k);
    L.TEMPLATES[k].items.forEach(c => assert(EXERCISES.some(e => e.code === c), 'нет кода ' + c));
  });
});
t('домашний шаблон: резинки, кор, мобильность', () => {
  const it = L.TEMPLATES.HOME.items;
  ['band_row', 'band_fly', 'glute_bridge_band', 'hip_abduction_band', 'bird_dog', 'plank', 'mobility'].forEach(c => assert(it.includes(c), 'дом: нет ' + c));
});
t('футбол включает разминку-мобильность', () => assert(L.TEMPLATES.FOOTBALL.items.includes('mobility')));

console.log('3. Планировщик недели');
const WS = '2026-12-21'; // понедельник
t('режим A: 2 зала, футбол по выбранным дням, зал не в день футбола', () => {
  const plan = L.planWeek({ weekStart: WS, mode: 'A', footballDays: [2, 6], hardAfterDates: [] });
  const gym = plan.filter(d => d.kind === 'gym'), fb = plan.filter(d => d.kind === 'football');
  assert.strictEqual(fb.length, 2); assert.strictEqual(gym.length, 2);
  gym.forEach(d => assert(d.dow !== 2 && d.dow !== 6));
  assert.strictEqual(plan.length, 7);
});
t('режим A: после «тяжело» (суббота) воскресенье без зала, и понедельник не ставится на след. день', () => {
  const plan = L.planWeek({ weekStart: WS, mode: 'A', footballDays: [1, 6], hardAfterDates: ['2026-12-21'] });
  const gym = plan.filter(d => d.kind === 'gym');
  assert(gym.every(d => d.dow !== 1 && d.dow !== 2 && d.dow !== 6), 'зал попал на футбол/день после: ' + gym.map(d => d.dow));
  assert.strictEqual(gym.length, 2);
  const tue = plan.find(d => d.dow === 2);
  assert.strictEqual(tue.kind, 'rest');
  assert(/тяжело после футбола/.test(tue.reason), 'нет пометки причины: ' + tue.reason);
});
t('режим A: «тяжело» в воскресенье блокирует понедельник следующей недели', () => {
  const plan = L.planWeek({ weekStart: WS, mode: 'A', footballDays: [3, 7], hardAfterDates: ['2026-12-20'] });
  const mon = plan.find(d => d.dow === 1);
  assert.notStrictEqual(mon.kind, 'gym', 'зал попал на день после тяжёлого футбола');
  assert(/тяжело после футбола/.test(mon.reason), 'нет причины: ' + mon.reason);
  assert.strictEqual(plan.filter(d => d.kind === 'gym').length, 2);
  console.log('     A+hard: зал ' + plan.filter(d => d.kind === 'gym').map(d => d.dowName).join(', '));
});
t('режим B: 3 зала, футбола нет', () => {
  const plan = L.planWeek({ weekStart: WS, mode: 'B', footballDays: [2, 6], hardAfterDates: [] });
  assert.strictEqual(plan.filter(d => d.kind === 'gym').length, 3);
  assert.strictEqual(plan.filter(d => d.kind === 'football').length, 0);
  console.log('     дни зала (B): ' + plan.filter(d => d.kind === 'gym').map(d => d.dowName).join(', '));
});
t('ротация шаблонов зала A→B→C', () => assert.deepStrictEqual([0, 1, 2, 3].map(L.gymTemplateByIndex), ['A', 'B', 'C', 'A']));

console.log('4. Демо-данные и отчёт за месяц');
const demo = L.buildDemoData('2026-12-26');
t('демо: 4 недели, есть зал/футбол/питание/симптомы', () => {
  assert(demo.workouts.length >= 8, 'мало тренировок: ' + demo.workouts.length);
  assert(demo.workouts.some(w => w.type === 'football'));
  assert(demo.workouts.some(w => w.type === 'gym'));
  assert(demo.symptoms.length >= 20);
  assert(demo.nutrition.length >= 10);
  assert(demo.workouts.every(w => w.sets.every(s => !/squat/i.test(s.exercise_code))));
});
t('демо: после тяжёлого футбола (сб) в понедельник зала нет', () => {
  const hard = demo.workouts.find(w => w.hard_after);
  assert(hard, 'нет тяжёлого футбола');
  const next = L.addDays(hard.date, 1);
  assert(!demo.workouts.some(w => w.date === next && w.type === 'gym'), 'зал на следующий день после тяжёлого футбола');
});
const rep = L.buildReport(demo, '2026-11-27', '2026-12-26');
t('отчёт: ключевые поля и арифметика', () => {
  assert(rep.workouts > 0 && rep.sets > 0 && rep.volume_kg > 0 && rep.avg_rpe > 0);
  const s = demo.workouts.filter(w => w.date >= '2026-11-27' && w.date <= '2026-12-26' && w.status !== 'planned');
  let vol = 0, n = 0, rpe = 0, rn = 0;
  s.forEach(w => w.sets.forEach(x => { n++; if (x.weight > 0) vol += x.weight * x.reps; if (x.rpe != null) { rpe += x.rpe; rn++; } }));
  assert.strictEqual(rep.sets, n);
  assert.strictEqual(rep.volume_kg, Math.round(vol));
  assert.strictEqual(rep.avg_rpe, Math.round(rpe / rn * 10) / 10);
});
t('отчёт: статусы прогресс/плато/регресс присутствуют', () => {
  const byStatus = {};
  rep.exercises.forEach(r => byStatus[r.status] = (byStatus[r.status] || 0) + 1);
  console.log('     статусы: ' + JSON.stringify(byStatus));
  assert(byStatus['прогресс'] > 0, 'нет прогресса'); assert(byStatus['плато'] > 0, 'нет плато'); assert(byStatus['регресс'] > 0, 'нет регресса');
  const pr = rep.exercises.find(r => r.code === 'db_press'); assert.strictEqual(pr.status, 'прогресс', 'db_press: ' + pr.status);
  const rg = rep.exercises.find(r => r.code === 'leg_ext'); assert.strictEqual(rg.status, 'регресс', 'leg_ext: ' + rg.status);
  const pl = rep.exercises.find(r => r.code === 'band_row'); assert.strictEqual(pl.status, 'плато', 'band_row: ' + pl.status);
});
t('отчёт: симптомы и отёчность посчитаны', () => {
  const S = rep.symptoms;
  assert(S.knees_after.n > 0 && S.knees_before.n > 0 && S.back.n > 0 && S.swelling.n > 0 && S.groin_after.n > 0);
  assert(S.swelling_by_time.length > 0);
  console.log('     колени после: ' + JSON.stringify(S.knees_after) + ', пах после: ' + JSON.stringify(S.groin_after));
});
t('отчёт: предупреждение про врача есть', () => assert(/врач/.test(rep.doctor_warning)));
t('рекомендация при симптоме > 5/10 срабатывает и предлагает замену', () => {
  const r2 = L.buildReport(demo, '2026-12-19', '2026-12-26');
  const txt = r2.recommendations.join(' ');
  assert(/Пах/.test(txt), 'нет рекомендации по паху: ' + txt);
  assert(/Ягодичный мост/.test(txt), 'нет замены: ' + txt);
});
t('рекомендации не содержат диагнозов и назначений лечения', () => {
  const bad = /(вылеч|лечить|принимайте|дозировк|таблетк|антибиотик|мг\/сут|назначаю|вам нужно пить|поставлен диагноз)/i;
  rep.recommendations.concat(L.nutritionHints(demo.profile)).forEach(s => assert(!bad.test(s), 'похоже на назначение: ' + s));
});

console.log('5. Питание и аллергии');
t('подсказки: вода и белок от веса, аллергия учтена, есть оговорка про врача', () => {
  const h = L.nutritionHints(demo.profile).join(' ');
  assert(/3000 мл/.test(h), 'нет воды от 100 кг: ' + h.slice(0, 120));
  assert(/120–160 г/.test(h), 'нет белка от 100 кг');
  assert(/молочн/i.test(h), 'аллергия на молочный белок не учтена');
  assert(/врач/i.test(h), 'нет оговорки про врача');
});

console.log('6. Гибкий график: 3 зала в одну неделю, 2 в следующую');
t('режим A по умолчанию: 2 зала и 2 футбола', () => {
  const p = L.planWeek({ weekStart: '2026-12-28', mode: 'A', footballDays: [2, 6], hardAfterDates: [] });
  assert.strictEqual(p.filter(d => d.kind === 'gym').length, 2);
  assert.strictEqual(p.filter(d => d.kind === 'football').length, 2);
});
t('переключатель на 3 зала: три зала, футбол на месте, зал не в дни футбола', () => {
  const p = L.planWeek({ weekStart: '2026-12-28', mode: 'A', footballDays: [2, 6], hardAfterDates: [], gymCount: 3 });
  const gyms = p.filter(d => d.kind === 'gym');
  const fbs = p.filter(d => d.kind === 'football');
  assert.strictEqual(gyms.length, 3);
  assert.strictEqual(fbs.length, 2);
  fbs.forEach(f => gyms.forEach(g => assert.notStrictEqual(g.date, f.date, 'зал в день футбола ' + f.date)));
  console.log('     залы: ' + gyms.map(g => g.dowName).join(', '));
});
t('переключатель на 1 и 4 зала работает', () => {
  assert.strictEqual(L.planWeek({ weekStart: '2026-12-28', mode: 'A', footballDays: [2, 6], hardAfterDates: [], gymCount: 1 }).filter(d => d.kind === 'gym').length, 1);
  assert.strictEqual(L.planWeek({ weekStart: '2026-12-28', mode: 'A', footballDays: [2, 6], hardAfterDates: [], gymCount: 4 }).filter(d => d.kind === 'gym').length, 4);
});
t('режим B + gymCount 2: два зала, футбола нет', () => {
  const p = L.planWeek({ weekStart: '2026-12-28', mode: 'B', footballDays: [], hardAfterDates: [], gymCount: 2 });
  assert.strictEqual(p.filter(d => d.kind === 'gym').length, 2);
  assert.strictEqual(p.filter(d => d.kind === 'football').length, 0);
});
t('выбор переносится на следующие недели, пока не изменён', () => {
  const plans = [{ week_start: '2026-12-28', gym_count: 3 }];
  assert.strictEqual(L.weekGymCountFrom(plans, '2026-12-28', 2), 3);
  assert.strictEqual(L.weekGymCountFrom(plans, '2027-01-04', 2), 3, 'следующая неделя наследует 3');
  assert.strictEqual(L.weekGymCountFrom(plans, '2026-12-21', 2), 2, 'до выбора — значение режима');
  const plans2 = plans.concat([{ week_start: '2027-01-04', gym_count: 2 }]);
  assert.strictEqual(L.weekGymCountFrom(plans2, '2027-01-04', 2), 2);
  assert.strictEqual(L.weekGymCountFrom(plans2, '2027-01-11', 2), 2, 'дальше снова 2');
  assert.strictEqual(L.weekGymCountFrom(plans2, '2027-01-18', 3), 2, 'выбор 2 переносится и в режиме B');
  assert.strictEqual(L.weekGymCountFrom([], '2027-01-04', 3), 3, 'без записей — значение режима');
});
t('демо-история: есть недели с 3 и с 2 залами, они совпадают с week_plans', () => {
  const demo = L.buildDemoData('2026-12-26');
  const cnt = {};
  demo.workouts.filter(w => w.type === 'gym').forEach(w => {
    const k = L.weekStart(w.date); cnt[k] = (cnt[k] || 0) + 1;
  });
  const vals = Object.values(cnt);
  assert(vals.includes(3), 'нет недели с 3 залами: ' + JSON.stringify(cnt));
  assert(vals.includes(2), 'нет недели с 2 залами');
  demo.week_plans.forEach(r => {
    assert(cnt[r.week_start] === r.gym_count, 'план ' + r.week_start + '=' + r.gym_count + ', а в истории ' + cnt[r.week_start]);
  });
  console.log('     залов по неделям: ' + JSON.stringify(cnt));
});

console.log('\nOK: ' + passed + ' проверок пройдено');
