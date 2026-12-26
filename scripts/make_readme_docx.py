# -*- coding: utf-8 -*-
"""Короткая записка .docx «GymLog 40+ — как запустить» для сдачи.
Запуск: <python с python-docx> scripts/make_readme_docx.py
"""
import json
import os
import sys

from docx import Document
from docx.shared import Cm, Pt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'deliverables')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(D, 'GymLog 40+ — как запустить.docx')

ex = json.load(open(os.path.join(D, 'export.json'), encoding='utf-8'))
rep = json.load(open(os.path.join(D, 'report_2026-11-27_2026-12-26.json'), encoding='utf-8'))
sets = sum(len(w.get('sets') or []) for w in ex['workouts'])
gym = [w for w in ex['workouts'] if w['type'] == 'gym']

doc = Document()
for s in doc.sections:
    s.left_margin = s.right_margin = Cm(1.5)
    s.top_margin = s.bottom_margin = Cm(1.2)
st = doc.styles['Normal']
st.font.name = 'Calibri'
st.font.size = Pt(11)

doc.add_heading('GymLog 40+ — дневник тренировок (MVP)', level=1)
doc.add_paragraph('PWA без сервера: зал, футбол, дом и питание. Данные — SQLite (sql.js) в IndexedDB браузера. '
                  'Python 3.14.9, Node 24.21.0. Проект: D:\\файлы Гермес\\38_GymLog_40plus')

doc.add_heading('1. Как открыть', level=2)
doc.add_paragraph('1. Онлайн (GitHub Pages): https://druzhininige-dotcom.github.io/gymlog-40plus/ — открыть на телефоне или ПК. '
                  'На телефоне: Chrome — «Установить приложение», iPhone Safari — «Поделиться → На экран „Домой“». После первого открытия работает офлайн.')
doc.add_paragraph('2. Код и архив: https://github.com/druzhininige-dotcom/gymlog-40plus')
doc.add_paragraph('3. Локально: в папке проекта выполнить python serve.py --port 8080 и открыть http://127.0.0.1:8080/')
doc.add_paragraph('4. Не открывать app/index.html двойным щелчком: по file:// браузер не загрузит WASM и service worker.')
doc.add_paragraph('5. Первый запуск — онбординг. В «Настройках» кнопка «Загрузить демо-данные» заполняет месяц истории.')

doc.add_heading('2. Что сделано', level=2)
doc.add_paragraph('Экраны: Онбординг → Главная (неделя) → Тренировка → Дневник → Прогресс → Питание → Настройки.')
doc.add_paragraph('Режимы: A — 2 зала + футбол 2 раза в неделю; B — 3 зала без футбола. '
                  'Зал не ставится на день футбола и на следующий день после отметки «тяжело после футбола».')
doc.add_paragraph('Гибкий график: число залов в неделю меняется в любой момент — на Главной и в Настройках переключатель '
                  '«Зал на этой неделе: 1 2 3 4 / как в режиме». Можно 3 зала в одну неделю и 2 в следующую; выбор хранится '
                  'отдельно (таблица week_plans) и переносится на следующие недели, пока его не изменить. История тренировок, '
                  'подходы, рекорды и месячный отчёт при этом не теряются: перестраивается только план недели.')
doc.add_paragraph('Упражнения: 23 карточки в 5 группах (спина и кор, ноги и колени, руки и плечи, кардио, дом). '
                  'Приседания, выпады и берпи исключены. У каждого упражнения нагрузка на сустав 0–3 и замена при боли.')
doc.add_paragraph('Тренировка: 10–12 упражнений, вес / повторы / подходы / RPE по каждому подходу, таймер отдыха 90 с, '
                  'заметка, симптомы 0–10 до и после, замена упражнения одной кнопкой.')
doc.add_paragraph('Симптомы: колени до/после, пах до/во время/после футбола, спина, отёчность 0–10 с временем суток, '
                  'заметки об аллергии.')
doc.add_paragraph('Питание: вода, белок, соль, самочувствие, аллергия. Только образовательные подсказки: '
                  'ориентир воды 30 мл на кг и белка 1,2–1,6 г на кг. При усилении боли или отёчности — «обратитесь к врачу». '
                  'Диагнозов, лечения и диет нет.')

doc.add_heading('3. Контрольные числа (демо-данные)', level=2)
t = doc.add_table(rows=1, cols=2)
t.style = 'Table Grid'
t.rows[0].cells[0].text = 'Показатель'
t.rows[0].cells[1].text = 'Значение'
rows = [
    ('Профиль', '%s, %d лет, %d кг, %d см, режим %s' % (ex['profile']['name'], ex['profile']['age'], ex['profile']['weight_kg'], ex['profile']['height_cm'], ex['profile']['mode'])),
    ('Период демо-истории', '28 дней до 2026-12-26 включительно'),
    ('Тренировок / из них зал', '%d / %d' % (len(ex['workouts']), len(gym))),
    ('Подходов', str(sets)),
    ('Упражнений в библиотеке', str(len(ex['exercises']))),
    ('Отчёт 27.11–26.12: объём', '%d кг' % rep['volume_kg']),
    ('Отчёт: средний RPE', str(rep['avg_rpe'])),
    ('Статусы упражнений', 'прогресс %d, плато %d, регресс %d' % (
        sum(1 for e in rep['exercises'] if e['status'] == 'прогресс'),
        sum(1 for e in rep['exercises'] if e['status'] == 'плато'),
        sum(1 for e in rep['exercises'] if e['status'] == 'регресс'))),
    ('Колени до / после, среднее', '%s / %s из 10' % (rep['symptoms']['knees_before']['avg'], rep['symptoms']['knees_after']['avg'])),
    ('Пах после футбола, макс.', '%s из 10' % rep['symptoms']['groin_after']['max']),
    ('Недели с разным числом залов', '30.11–06.12 — 3 зала (Пн, Ср, Пт); 07.12–13.12 — 2 зала (Пн, Ср)'),
    ('Проверок: логика / приёмка в браузере / сверка', '27 / 54 / 68 — все пройдены'),
]
for a, b in rows:
    c = t.add_row().cells
    c[0].text = a
    c[1].text = b

doc.add_heading('4. Ограничения', level=2)
doc.add_paragraph('Данные живут только в этом браузере на этом устройстве: очистка данных сайта удалит журнал, нужен экспорт JSON/CSV. '
                  'Синхронизации и облака нет (MVP без бэкенда). Приложение образовательное, не медицинская рекомендация: '
                  'диагнозов, лечения и диет нет, при усилении боли или отёчности — обратиться к врачу.')

doc.save(OUT)
print('saved', OUT, os.path.getsize(OUT))
