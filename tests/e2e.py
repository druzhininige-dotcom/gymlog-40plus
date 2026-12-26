# -*- coding: utf-8 -*-
"""E2E приёмка GymLog 40+: Playwright (chromium) против локального сервера.
Запуск: <python с playwright> tests/e2e.py [base_url]
Проверяет: онбординг, план недели (режим A/B), тренировка (подходы, симптомы, таймер),
дневник, отчёт за месяц, питание, экспорт JSON/CSV, сохранение после перезагрузки.
"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8137/'
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'deliverables')
E2E_OUT = os.path.join(OUT, 'e2e')
SHOTS = os.path.join(OUT, 'screenshots')
os.makedirs(SHOTS, exist_ok=True)
os.makedirs(E2E_OUT, exist_ok=True)

checks = []


def no_squat(text):
    low = text.lower()
    for marker in ('приседания и упражнения', 'приседания исключены'):
        i = low.find(marker)
        while i >= 0:
            j = low.find('\n', i)
            low = low[:i] + (low[j:] if j >= 0 else '')
            i = low.find(marker)
    return 'приседан' not in low and 'squat' not in low


def ok(name, cond, extra=''):
    checks.append((name, bool(cond), extra))
    print(('  ok  ' if cond else '  FAIL ') + name + ((' — ' + str(extra)) if extra else ''))
    if not cond:
        raise AssertionError(name + ' ' + str(extra))


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 430, 'height': 900}, accept_downloads=True, locale='ru-RU')
    page = ctx.new_page()
    errors = []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    dialogs = []

    def on_dialog(d):
        dialogs.append((d.type, d.message))
        d.accept('1' if d.type == 'prompt' else None)

    page.on('dialog', on_dialog)
    page.goto(BASE, wait_until='load')
    try:
        page.wait_for_selector('#ob_save', timeout=20000)
    except Exception:
        page.reload(wait_until='load')
        page.wait_for_selector('#ob_save', timeout=20000)
    page.screenshot(path=os.path.join(SHOTS, '01_онбординг.png'))

    # --- онбординг
    body = page.inner_text('body')
    ok('онбординг: предупреждение про врача', 'врач' in body.lower())
    ok('онбординг: два режима A/B', page.locator('.mode').count() == 2)
    page.click('.mode[data-act="mode"][data-mode="B"]')
    ok('переключение на режим B скрывает дни футбола', not page.locator('#ob_football_box').is_visible())
    page.click('.mode[data-act="mode"][data-mode="A"]')
    ok('режим A показывает дни футбола', page.locator('#ob_football_box').is_visible())
    page.fill('#ob_name', 'Артём')
    page.fill('#ob_age', '40')
    page.fill('#ob_weight', '100')
    page.fill('#ob_height', '180')
    page.fill('#ob_allergies', 'пыльца, молочный белок')
    page.click('#ob_save')
    page.wait_for_selector('.daylist', timeout=15000)
    body = page.inner_text('body')
    ok('главная: неделя и режим A', 'Режим A' in body and 'Неделя' in body)
    ok('главная: 7 дней в плане', page.locator('.daylist .day').count() == 7)
    ok('главная: 7 ячеек в полосе недели', page.locator('.weekstrip .ws').count() == 7)
    ok('главная: есть футбол в плане', page.locator('.kind.k-fb').count() >= 1)
    ok('главная: приседаний в интерфейсе нет', no_squat(body))
    ok('главная: предупреждение про врача', 'врач' in body.lower())
    page.screenshot(path=os.path.join(SHOTS, '02_главная.png'), full_page=True)

    # --- настройки: демо-данные
    page.click('.tabbar a[href="#/settings"]')
    page.wait_for_selector('[data-act="demo"]')
    page.click('[data-act="demo"]')
    page.wait_for_selector('.daylist', timeout=20000)
    page.wait_for_timeout(600)
    body = page.inner_text('body')
    ok('демо-данные загружены: есть отметки выполненных', page.locator('.ws.done').count() >= 1, page.locator('.ws.done').count())
    page.screenshot(path=os.path.join(SHOTS, '03_главная_демо.png'), full_page=True)

    # --- дневник: история
    page.click('.tabbar a[href="#/diary"]')
    page.wait_for_selector('#hist_ex')
    page.select_option('#hist_ex', 'db_press')
    page.wait_for_timeout(500)
    hist_txt = page.inner_text('#hist_out')
    ok('дневник: история по упражнению «Жим гантелей лёжа»', 'e1RM' in hist_txt, hist_txt[:120].replace('\n', ' | '))
    ok('дневник: записи тренировок есть', page.locator('.wrow').count() >= 8, page.locator('.wrow').count())
    page.click('#diary_filters .chip[data-type="football"]')
    vis = page.locator('.wrow:visible').count()
    ok('дневник: фильтр «Футбол» работает', vis >= 1 and vis < page.locator('.wrow').count(), vis)
    page.screenshot(path=os.path.join(SHOTS, '04_дневник.png'), full_page=True)

    # --- новая тренировка в зале: подходы, замена, симптомы, таймер, завершение
    page.click('.tabbar a[href="#/home"]')
    page.wait_for_selector('.daylist')
    # берём день без тренировки (кнопка «Начать тренировку в зале»)
    btn = page.locator('[data-act="start"][data-type="gym"]').first
    if btn.count() == 0:
        # все дни недели уже заняты демо — берём будний день «Дом» нельзя, поэтому создаём через кардио-день
        btn = page.locator('[data-act="start"][data-type="home"]').first
    btn.click()
    page.wait_for_selector('.exlist .ex', timeout=15000)
    n_ex = page.locator('.exlist .ex').count()
    ok('тренировка: 10–12 упражнений', 10 <= n_ex <= 12, n_ex)
    body = page.inner_text('body')
    ok('тренировка: нет приседаний', no_squat(body))
    ok('тренировка: есть блок симптомов и заметка', page.locator('.symform').count() >= 2 and page.locator('#w_note').count() == 1)

    card = page.locator('.exlist .ex').first
    code = card.get_attribute('data-code')
    card.locator('[data-f="weight"]').fill('25')
    card.locator('[data-f="reps"]').fill('10')
    card.locator('[data-f="rpe"]').fill('7.5')
    card.locator('[data-act="addset"]').click()
    page.wait_for_timeout(700)
    card = page.locator('.exlist .ex[data-code="%s"]' % code)
    ok('подход сохранён и показан в таблице', card.locator('.sets tbody tr').count() == 1, card.locator('.sets').inner_text().replace('\n', ' '))
    ok('подход: вес/повторы/RPE отображаются', '25' in card.inner_text() and '7.5' in card.inner_text())
    # второй подход с другим весом
    card.locator('[data-f="weight"]').fill('27.5')
    card.locator('[data-f="reps"]').fill('8')
    card.locator('[data-f="rpe"]').fill('8')
    card.locator('[data-act="addset"]').click()
    page.wait_for_timeout(700)
    card = page.locator('.exlist .ex[data-code="%s"]' % code)
    ok('второй подход добавлен', card.locator('.sets tbody tr').count() == 2)
    ok('нумерация подходов 1 и 2', '1' in card.locator('.sets tbody tr').nth(0).inner_text() and '2' in card.locator('.sets tbody tr').nth(1).inner_text())

    # замена упражнения (prompt -> 1)
    page.locator('.exlist .ex [data-act="sub"]').nth(1).click()
    page.wait_for_timeout(800)
    ok('замена упражнения: диалог и новая карточка', any(t == 'prompt' for t, _ in dialogs))

    # симптомы: колени "до" = 3, спина = 2
    f0 = page.locator('.symform').nth(0)
    f0.locator('[data-sym="knees"]').select_option('3')
    f0.locator('[data-sym="back"]').select_option('2')
    f0.locator('[data-sym="swelling"]').select_option('1')
    f0.locator('[data-sym="swelling_time"]').select_option('утро')
    f0.locator('[data-act="saveSym"]').click()
    page.wait_for_timeout(700)
    f0 = page.locator('.symform').nth(0)
    ok('симптомы сохранены (значения остались)', f0.locator('[data-sym="knees"]').input_value() == '3' and f0.locator('[data-sym="swelling_time"]').input_value() == 'утро')

    # таймер
    t_before = page.inner_text('#timertext')
    page.click('[data-act="timer"]')
    page.wait_for_timeout(1600)
    tt = page.inner_text('#timertext')
    ok('таймер отдыха тикает', 'Таймер отдыха' in t_before and tt != t_before, t_before + ' -> ' + tt)

    # заметка и завершение
    page.fill('#w_note', 'E2E: самочувствие нормальное')
    page.fill('#w_dur', '55')
    page.screenshot(path=os.path.join(SHOTS, '05_тренировка.png'))
    page.click('[data-act="finish"]')
    page.wait_for_selector('.daylist', timeout=10000)
    ok('тренировка завершена, возврат на главную', page.locator('.daylist').count() == 1)

    # --- отчёт за месяц
    page.click('.tabbar a[href="#/progress"]')
    page.wait_for_selector('.tbl', timeout=15000)
    body = page.inner_text('body')
    ok('прогресс: средний RPE и тоннаж', 'средний RPE' in body and 'тоннажа' in body)
    ok('прогресс: статусы прогресс/плато', ('прогресс' in body) and ('плато' in body))
    ok('прогресс: симптомы по фазам', 'Пах во время' in body and 'Колени после' in body and 'Отёчность по времени суток' in body)
    ok('прогресс: рекомендации по замене', 'Рекомендации по замене' in body)
    ok('прогресс: предупреждение про врача', 'врач' in body.lower())
    ok('прогресс: заметки по аллергии', 'Аллергия: заметки' in body)
    page.screenshot(path=os.path.join(SHOTS, '06_прогресс.png'), full_page=True)

    # экспорт JSON через прогресс
    with page.expect_download() as dl:
        page.click('[data-act="exportJson"]')
    d = dl.value
    jpath = os.path.join(E2E_OUT, 'export_from_app.json')
    d.save_as(jpath)
    data_json = json.load(open(jpath, encoding='utf-8'))
    ok('экспорт JSON из приложения: профиль и тренировки', data_json.get('profile', {}).get('name') == 'Артём' and len(data_json.get('workouts', [])) >= 8, len(data_json.get('workouts', [])))
    codes = {s['exercise_code'] for w in data_json['workouts'] for s in w['sets']}
    ok('экспорт JSON: наши подходы в базе', code in codes, code)

    # экспорт CSV: 4 файла
    dls = []
    page.on('download', lambda dd: dls.append(dd))
    page.click('[data-act="exportCsv"]')
    page.wait_for_timeout(2500)
    ok('экспорт CSV: 4 файла', len(dls) >= 4, [x.suggested_filename for x in dls])
    for dd in dls:
        dd.save_as(os.path.join(E2E_OUT, dd.suggested_filename))
    sets_csv = open(os.path.join(E2E_OUT, 'gymlog_sets.csv'), encoding='utf-8-sig').read()
    ok('CSV подходов: есть строка с нашим упражнением и весом 25', (code in sets_csv) and ('"25"' in sets_csv))
    ok('CSV: 9 колонок в шапке', sets_csv.splitlines()[0].count(';') == 8, sets_csv.splitlines()[0])

    # --- питание
    page.click('.tabbar a[href="#/nutrition"]')
    page.wait_for_selector('#n_water')
    page.fill('#n_water', '2500')
    page.fill('#n_protein', '130')
    page.select_option('#n_salt', 'средняя')
    page.fill('#n_well', '7')
    page.fill('#n_allergy', 'после улицы — чихание')
    page.click('[data-act="saveNutrition"]')
    page.wait_for_timeout(900)
    body = page.inner_text('body')
    ok('питание: запись сохранена и видна в таблице', '2500' in body and '130' in body)
    ok('питание: подсказки образовательные и учитывают аллергию', ('ориентир 3000 мл' in body) and ('Ваша аллергия учтена' in body) and ('Никаких диет' in body))
    ok('питание: предупреждение про врача', 'обратитесь к врачу' in body.lower())
    page.screenshot(path=os.path.join(SHOTS, '07_питание.png'), full_page=True)

    # --- перезагрузка: данные сохраняются (IndexedDB + SQLite)
    page.reload(wait_until='load')
    page.wait_for_selector('.wrap', timeout=20000)
    page.wait_for_timeout(1500)
    page.evaluate("location.hash = '#/home'")
    page.wait_for_selector('.daylist', timeout=20000)
    body = page.inner_text('body')
    ok('после перезагрузки: профиль и демо-данные на месте', 'Артём' in body and page.locator('.ws.done').count() >= 1)
    page.click('.tabbar a[href="#/diary"]')
    page.wait_for_selector('.wrow')
    ok('после перезагрузки: тренировки в дневнике', page.locator('.wrow').count() >= 9, page.locator('.wrow').count())
    page.click('.tabbar a[href="#/progress"]')
    page.wait_for_selector('h1:has-text("Прогресс")', timeout=15000)
    page.wait_for_timeout(500)
    body = page.inner_text('body')
    ok('после перезагрузки: отчёт считается', 'средний RPE' in body)

    # --- режим B на главной
    page.click('.tabbar a[href="#/settings"]')
    page.wait_for_selector('.mode[data-act="smode"][data-mode="B"]')
    page.click('.mode[data-act="smode"][data-mode="B"]')
    page.click('[data-act="saveProfile"]')
    page.wait_for_timeout(800)
    page.click('.tabbar a[href="#/home"]')
    page.wait_for_selector('.daylist')
    ok('режим B: футбола в плане нет', page.locator('.kind.k-fb').count() == 0)
    page.screenshot(path=os.path.join(SHOTS, '08_главная_режимB.png'), full_page=True)
    # вернуть A
    page.click('.tabbar a[href="#/settings"]')
    page.wait_for_selector('.mode[data-act="smode"][data-mode="A"]')
    page.click('.mode[data-act="smode"][data-mode="A"]')
    page.click('[data-act="saveProfile"]')
    page.wait_for_timeout(600)

    # --- гибкий график: 3 зала на этой неделе, 2 на следующей, достигнутое сохраняется
    page.click('.tabbar a[href="#/home"]')
    page.wait_for_selector('.daylist')
    gyms_before = page.locator('.daylist .kind.k-gym').count()
    fbs_before = page.locator('.daylist .kind.k-fb').count()
    done_before = page.locator('.ws.done').count()
    ok('гибкий график: по умолчанию в плане 2 зала и 2 футбола', gyms_before == 2 and fbs_before == 2, (gyms_before, fbs_before))
    ok('гибкий график: переключатель виден на главной', page.locator('.flex-plan [data-act="weekgym"]').count() >= 5)
    page.click('.flex-plan [data-act="weekgym"][data-n="3"]')
    page.wait_for_selector('.daylist')
    page.wait_for_timeout(700)
    ok('гибкий график: выбрал 3 зала — в плане 3 зала, футбол остался', page.locator('.daylist .kind.k-gym').count() == 3 and page.locator('.daylist .kind.k-fb').count() == 2,
       (page.locator('.daylist .kind.k-gym').count(), page.locator('.daylist .kind.k-fb').count()))
    ok('гибкий график: выбор виден в заголовке', 'Зал на этой неделе: 3' in page.inner_text('body'))
    ok('гибкий график: отметки выполненных не пропали', page.locator('.ws.done').count() == done_before, (done_before, page.locator('.ws.done').count()))
    page.screenshot(path=os.path.join(SHOTS, '09_гибкий_график_3_зала.png'), full_page=True)
    page.reload(wait_until='load')
    page.wait_for_selector('.wrap', timeout=20000)
    page.wait_for_timeout(1200)
    page.evaluate("location.hash = '#/home'")
    page.wait_for_selector('.daylist', timeout=20000)
    ok('гибкий график: после перезагрузки осталось 3 зала', page.locator('.daylist .kind.k-gym').count() == 3, page.locator('.daylist .kind.k-gym').count())
    page.click('.tabbar a[href="#/diary"]')
    page.wait_for_selector('.wrow')
    rows_after = page.locator('.wrow').count()
    ok('гибкий график: история тренировок не изменилась', rows_after >= 9, rows_after)
    page.click('.tabbar a[href="#/progress"]')
    page.wait_for_selector('.tbl', timeout=15000)
    page.wait_for_timeout(600)
    body = page.inner_text('body')
    ok('гибкий график: отчёт за месяц по-прежнему считается', 'средний RPE' in body and 'тоннажа' in body)
    # обратно на 2 зала — как в режиме
    page.click('.tabbar a[href="#/home"]')
    page.wait_for_selector('.daylist')
    page.click('.flex-plan [data-act="weekgym"][data-n="2"]')
    page.wait_for_selector('.daylist')
    page.wait_for_timeout(700)
    ok('гибкий график: вернул 2 зала — план снова 2+2', page.locator('.daylist .kind.k-gym').count() == 2 and page.locator('.daylist .kind.k-fb').count() == 2,
       (page.locator('.daylist .kind.k-gym').count(), page.locator('.daylist .kind.k-fb').count()))
    # тот же переключатель в настройках
    page.click('.tabbar a[href="#/settings"]')
    page.wait_for_selector('#s_gym_now')
    ok('настройки: блок «Тренировок в зале на неделе» с переключателем', 'Тренировок в зале на неделе' in page.inner_text('body') and page.locator('[data-act="weekgym"]').count() >= 5)
    ok('в консоли нет ошибок JS', not errors, errors[:3])
    ctx.close()
    b.close()

print('\nE2E OK: %d проверок' % len(checks))
with open(os.path.join(E2E_OUT, 'e2e_checks.json'), 'w', encoding='utf-8') as f:
    json.dump([{'name': n, 'ok': o, 'extra': str(e)} for n, o, e in checks], f, ensure_ascii=False, indent=1)
