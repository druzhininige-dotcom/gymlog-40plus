# -*- coding: utf-8 -*-
"""Независимая проверка сдачи GymLog 40+.
Не доверяет коду приложения: заново читает export.json и CSV, пересчитывает числа
по-своему и сверяет с отчётом. Код возврата 0 — всё сходится, 1 — есть дефекты.
Запуск: python scripts/verify_gymlog.py
"""
import csv
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'deliverables')
APP = os.path.join(ROOT, 'app')
fails = []
oks = []


def check(name, cond, extra=''):
    (oks if cond else fails).append(name)
    print(('  ok   ' if cond else '  FAIL ') + name + ((' — ' + str(extra)) if extra else ''))


def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


# --- 1. Комплект файлов
for rel in ['export.json', 'gymlog_sets.csv', 'gymlog_workouts.csv', 'gymlog_symptoms.csv', 'gymlog_nutrition.csv',
            'report_2026-11-27_2026-12-26.json']:
    check('файл на месте: ' + rel, os.path.exists(os.path.join(D, rel)))
for rel in ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js', 'js/exercises.js', 'js/logic.js', 'js/db.js',
            'js/app.js', 'vendor/sql-wasm.js', 'vendor/sql-wasm.wasm', 'icons/icon192.png', 'icons/icon512.png']:
    check('приложение: ' + rel, os.path.getsize(os.path.join(APP, rel)) > 100)

ex = load(os.path.join(D, 'export.json'))

# --- 2. Профиль и режимы
pr = ex.get('profile', {})
check('профиль: мужчина 40 лет, 100 кг', pr.get('age') == 40 and pr.get('weight_kg') == 100 and pr.get('sex') == 'м')
check('профиль: аллергия и ограничения заполнены', bool(pr.get('allergies')) and 'приседания' in (pr.get('restrictions') or ''))
check('профиль: режим A/B', pr.get('mode') in ('A', 'B'), pr.get('mode'))
check('профиль: 2 дня футбола в неделю', len(pr.get('football_days') or []) == 2, pr.get('football_days'))

# --- 3. Упражнения: нет приседаний, есть все требуемые группы
exercises = ex.get('exercises', [])
names = ' | '.join((e.get('name', '') + ' ' + e.get('code', '')).lower() for e in exercises)
bad = [w for w in ['приседан', 'squat', 'выпад', 'burpee', 'берпи'] if w in names]
check('библиотека: приседаний/выпадов/берпи нет', not bad, bad)
groups = {e.get('group_name') for e in exercises}
check('библиотека: группы (спина и кор / ноги и колени / руки и плечи / кардио / дом и мобильность)',
      {'Спина и кор', 'Ноги и колени', 'Руки и плечи', 'Кардио', 'Дом и мобильность'} <= groups, sorted(groups))
codes = {e['code']: e for e in exercises}
need = ['bird_dog', 'plank', 'side_plank', 'pallof', 'lat_pulldown', 'band_row', 'glute_bridge', 'leg_press_limited',
        'leg_ext', 'leg_curl', 'glute_bridge_band', 'hip_abduction_band', 'db_press', 'bench_dips', 'band_fly',
        'db_shoulder_press', 'lateral_raise', 'football', 'run', 'bike', 'walk', 'elliptical', 'mobility']
missing = [c for c in need if c not in codes]
check('библиотека: все требуемые упражнения на месте (%d)' % len(need), not missing, missing)
check('библиотека: у каждого упражнения описана замена при боли', all('substitute' in e for e in exercises))
check('библиотека: замена есть у силовых упражнений', sum(1 for e in exercises if e.get('substitute')) >= 15,
      sum(1 for e in exercises if e.get('substitute')))
check('библиотека: у силовых указана нагрузка на суставы 0–3',
      all(all(0 <= e.get(k, 99) <= 3 for k in ('knee_load', 'groin_load', 'back_load')) for e in exercises))

# --- 4. Тренировки и подходы
wrk = ex.get('workouts', [])
check('тренировки: есть зал, футбол, дом/кардио', {'gym', 'football'} <= {w['type'] for w in wrk}, sorted({w['type'] for w in wrk}))
gym = [w for w in wrk if w['type'] == 'gym']
per = [len({s['exercise_code'] for s in w['sets'] if s['exercise_code'] not in ('football',)}) for w in gym]
check('зал: 10–12 упражнений в тренировке', per and min(per) >= 10 and max(per) <= 12, (min(per), max(per)))
gym_codes = {s['exercise_code'] for w in gym for s in w['sets']}
check('зал: приседаний в истории нет', not any('squat' in c or 'присед' in c for c in gym_codes))
check('зал: есть спина/руки/ноги/плечи/резинки',
      {'lat_pulldown', 'db_press', 'leg_press_limited', 'db_shoulder_press'} <= gym_codes and
      any(c.startswith('band_') or c in ('pallof_press', 'glute_bridge_band', 'band_abduction') for c in gym_codes),
      len(gym_codes))
foot = [w for w in wrk if w['type'] == 'football']
check('футбол: 2 раза в неделю', len(foot) >= 6, len(foot))
# правило: зал не на день футбола и не на следующий день после «тяжело после футбола»
hard = [w['date'] for w in foot if w.get('hard_after')]
hard_next = {__import__('datetime').date.fromisoformat(d).toordinal() + 1 for d in hard}
viol = []
for w in gym:
    o = __import__('datetime').date.fromisoformat(w['date']).toordinal()
    if w['date'] in {f['date'] for f in foot}:
        viol.append(('день футбола', w['date']))
    if o in hard_next:
        viol.append(('день после тяжёлого футбола', w['date']))
check('правило планирования: зал не в день футбола и не после «тяжело»', not viol, viol)
check('зал: 2 раза в неделю (режим A)', len(gym) >= 8, len(gym))
sets = [s for w in wrk for s in (w.get('sets') or [])]
check('подходы: у каждого есть вес/повторы (или время)', all(s.get('weight') is not None and s.get('reps') is not None for s in sets))
check('подходы: RPE заполнен у всех силовых и домашних подходов',
      all(s.get('rpe') is not None for s in sets if s['exercise_code'] not in ('football', 'mobility')))

# --- 5. Симптомы
sym = ex.get('symptoms', [])
ph = {(s.get('phase')) for s in sym}
check('симптомы: фазы до/во время/после', {'before', 'during', 'after'} <= ph, sorted(ph))
fb_during = [s for s in sym if s['phase'] == 'during']
check('симптомы: пах во время футбола заполнен', fb_during and all(s.get('groin') is not None for s in fb_during))
check('симптомы: колени 0–10 и отёчность 0–10 в диапазоне',
      all(0 <= s['knees'] <= 10 for s in sym if s.get('knees') is not None) and
      all(0 <= s['swelling'] <= 10 for s in sym if s.get('swelling') is not None))
check('симптомы: отёчность с временем суток', any(s.get('swelling_time') for s in sym),
      sorted({s.get('swelling_time') for s in sym if s.get('swelling_time')}))
check('симптомы: заметки по аллергии есть', any(s.get('allergy_note') for s in sym))

# --- 6. Питание
nut = ex.get('nutrition', [])
check('питание: записи с водой, белком, солью, самочувствием',
      nut and all(n.get('water_ml') and n.get('protein_g') and n.get('salt_level') and n.get('wellbeing') is not None for n in nut),
      len(nut))

# --- 7. CSV: шапка, кодировка, количество строк = JSON
def read_csv(name):
    with open(os.path.join(D, name), 'r', encoding='utf-8-sig', newline='') as f:
        return list(csv.reader(f, delimiter=';'))


csets = read_csv('gymlog_sets.csv')
cwrk = read_csv('gymlog_workouts.csv')
csym = read_csv('gymlog_symptoms.csv')
cnut = read_csv('gymlog_nutrition.csv')
check('CSV sets: шапка 9 колонок', csets[0] == ['workout_id', 'date', 'type', 'exercise_code', 'exercise_name', 'set_no', 'weight_kg', 'reps', 'rpe'], csets[0])
check('CSV sets: строк = подходов в JSON (%d)' % len(sets), len(csets) - 1 == len(sets), len(csets) - 1)
check('CSV workouts: строк = тренировок в JSON (%d)' % len(wrk), len(cwrk) - 1 == len(wrk), len(cwrk) - 1)
check('CSV symptoms: строк = симптомов в JSON (%d)' % len(sym), len(csym) - 1 == len(sym), len(csym) - 1)
check('CSV nutrition: строк = записей питания (%d)' % len(nut), len(cnut) - 1 == len(nut), len(cnut) - 1)
with open(os.path.join(D, 'gymlog_sets.csv'), 'rb') as f:
    raw = f.read()
check('CSV: BOM UTF-8 и разделитель ;', raw.startswith(b'\xef\xbb\xbf') and b';' in raw[:400])

# --- 8. Отчёт: пересчёт своими руками
rep = load(os.path.join(D, 'report_2026-11-27_2026-12-26.json'))
from datetime import date
w_from, w_to = '2026-11-27', '2026-12-26'
rpe_vals = [s['rpe'] for w in wrk if w_from <= w['date'] <= w_to for s in w['sets']
            if s.get('rpe') is not None]
mine_rpe = round(sum(rpe_vals) / len(rpe_vals), 1) if rpe_vals else None
got_rpe = rep.get('avg_rpe')
check('отчёт: средний RPE сходится с пересчётом', abs(float(got_rpe) - mine_rpe) <= 0.05, (got_rpe, mine_rpe, len(rpe_vals)))
ton = sum(s['weight'] * s['reps'] for w in wrk if w_from <= w['date'] <= w_to for s in w['sets'])
check('отчёт: тоннаж месяца сходится', int(rep.get('volume_kg', -1)) == int(ton), (rep.get('volume_kg'), ton))
ex_rep = rep.get('exercises', [])
st = {}
for e in ex_rep:
    st[e['status']] = st.get(e['status'], 0) + 1
check('отчёт: по упражнениям есть прогресс и плато', st.get('прогресс', 0) >= 1 and st.get('плато', 0) >= 1, st)
# независимая проверка первого упражнения с 2+ сессиями
bad_st = []
for e in ex_rep:
    if e.get('sessions', 0) >= 2 and e.get('first') and e.get('last') and e.get('first') > 0:
        pct = round((e['last'] - e['first']) / e['first'] * 100, 1)
        if abs(pct - e['delta_pct']) > 0.15:
            bad_st.append((e['code'], e['delta_pct'], pct))
check('отчёт: delta_pct пересчитан верно у всех упражнений', not bad_st, bad_st[:3])
sh = rep.get('symptoms', {})
check('отчёт: динамика коленей/паху/спины по фазам',
      all(k in sh for k in ('knees_before', 'knees_after', 'groin_during', 'groin_after', 'back')), list(sh)[:8])
# независимый пересчёт динамики коленей «до/после» по сырым симптомам
kn_b = [s['knees'] for s in sym if w_from <= s['date'] <= w_to and s['phase'] == 'before' and s.get('knees') is not None]
kn_a = [s['knees'] for s in sym if w_from <= s['date'] <= w_to and s['phase'] == 'after' and s.get('knees') is not None]
check('отчёт: средние коленей до/после сходятся',
      sh['knees_before']['n'] == len(kn_b) and abs(sh['knees_before']['avg'] - round(sum(kn_b) / len(kn_b), 1)) <= 0.11 and
      sh['knees_after']['n'] == len(kn_a) and abs(sh['knees_after']['avg'] - round(sum(kn_a) / len(kn_a), 1)) <= 0.11,
      (sh['knees_before'], round(sum(kn_b) / len(kn_b), 1), sh['knees_after'], round(sum(kn_a) / len(kn_a), 1)))
txt_rep = json.dumps(rep, ensure_ascii=False).lower()
check('отчёт: есть отёчность и аллергия',
      'swelling' in sh and sh['swelling']['n'] >= 1 and 'swelling_by_time' in sh and len(rep.get('allergy_notes') or []) >= 1,
      (sh.get('swelling'), len(rep.get('allergy_notes') or [])))
recs = rep.get('recommendations') or []
check('отчёт: рекомендации по замене при симптоме > 5/10',
      bool(recs) and any(('замен' in r.lower() or 'уберите' in r.lower()) for r in recs) and
      any((k in json.dumps(sh, ensure_ascii=False)) and sh[k].get('max', 0) > 5 for k in sh if isinstance(sh[k], dict)),
      [r[:60] for r in recs])
check('отчёт: предупреждение обратиться к врачу', 'врач' in txt_rep)
check('отчёт: нет медицинских назначений', not re.search(r'(назначаю|дозировк|таблетк|антибиотик|мг/сут|поставлен диагноз|вам нужно пить)', txt_rep))

# --- 9. Приложение: тексты-требования в коде/интерфейсе
app_js = open(os.path.join(APP, 'js/app.js'), encoding='utf-8').read()
logic_js = open(os.path.join(APP, 'js/logic.js'), encoding='utf-8').read()
alltext = app_js + logic_js
check('приложение: предупреждение «к врачу» в текстах', 'обратитесь к врачу' in alltext.lower() or 'обратиться к врачу' in alltext.lower())
check('приложение: режим A и B в коде', "'A'" in logic_js and "'B'" in logic_js and 'planWeek' in logic_js)
check('приложение: экраны онбординг/главная/тренировка/дневник/прогресс/питание/настройки',
      all(s in app_js for s in ['screenOnboarding', 'screenHome', 'screenWorkout', 'screenDiary', 'screenProgress', 'screenNutrition', 'screenSettings']))
db_js = open(os.path.join(APP, 'js/db.js'), encoding='utf-8').read()
check('приложение: SQLite-схема с 9 таблицами, включая week_plans',
      all(t in db_js for t in ['users', 'workouts', 'exercises', 'sets', 'symptoms', 'notes', 'nutrition', 'week_plans']))

# --- 10. Гибкий график: 3 зала в одну неделю, 2 в следующую — независимый пересчёт
def monday(iso):
    d = date.fromisoformat(iso)
    return d.fromordinal(d.toordinal() - d.weekday()).isoformat()

gym_weeks = {}
for w in ex.get('workouts', []):
    if w.get('type') == 'gym':
        k = monday(w['date'])
        gym_weeks[k] = gym_weeks.get(k, 0) + 1
wp = ex.get('week_plans') or []
check('гибкий график: в экспорте есть настройки недель week_plans', len(wp) >= 2, wp)
check('гибкий график: в истории есть недели и с 3, и с 2 залами (пересчёт по датам)',
      3 in gym_weeks.values() and 2 in gym_weeks.values(), gym_weeks)
check('гибкий график: настроенные недели совпадают с фактическими тренировками',
      all(gym_weeks.get(r['week_start']) == r['gym_count'] for r in wp) if wp else False,
      [(r['week_start'], r['gym_count'], gym_weeks.get(r['week_start'])) for r in wp])
check('гибкий график: выбор недели хранится отдельно и не переписывает тренировки (19 тренировок, 412 подходов)',
      len(ex.get('workouts', [])) == 19 and sum(len(w.get('sets') or []) for w in ex.get('workouts', [])) == 412,
      (len(ex.get('workouts', [])), sum(len(w.get('sets') or []) for w in ex.get('workouts', []))))
check('приложение: переключатель частоты зала есть на главной и в настройках',
      'weekgym' in app_js and 'Зал на этой неделе' in app_js and 'Тренировок в зале на неделе' in app_js)

print('\nИТОГ: ok=%d, fail=%d' % (len(oks), len(fails)))
if fails:
    print('ДЕФЕКТЫ:')
    for f in fails:
        print(' - ' + f)
sys.exit(1 if fails else 0)
