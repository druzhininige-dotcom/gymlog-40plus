/* GymLog 40+ — библиотека упражнений.
   Правило: приседаний и упражнений, провоцирующих боль в коленях/паховой области/пояснице, в библиотеке НЕТ.
   Нагрузка: 0 — нет, 1 — низкая, 2 — средняя, 3 — высокая. sub — код замены при боли > 5/10. */
(function (root) {
  var EXERCISES = [
    // --- Спина и кор ---
    { code: 'bird_dog', name: 'Bird-dog (ласточка на четвереньках)', group_name: 'Спина и кор', place: 'дом/зал', equipment: 'коврик', is_cardio: 0,
      knee: 0, groin: 0, back: 1, scheme: '3 × 8–10 на сторону', sub: 'plank',
      how: 'Опора на кисти и колени. Медленно вытянуть противоположные руку и ногу, задержка 2 с, вернуться. Спина ровная, без прогиба.' },
    { code: 'plank', name: 'Планка', group_name: 'Спина и кор', place: 'дом/зал', equipment: 'коврик', is_cardio: 0,
      knee: 0, groin: 0, back: 1, scheme: '3 × 20–40 с', sub: 'bird_dog',
      how: 'Локти под плечами, таз не провисает и не задран. Дыхание ровное, поясница без боли.' },
    { code: 'side_plank', name: 'Боковая планка', group_name: 'Спина и кор', place: 'дом/зал', equipment: 'коврик', is_cardio: 0,
      knee: 0, groin: 1, back: 1, scheme: '3 × 15–30 с на сторону', sub: 'plank',
      how: 'Опора на предплечье и колено (облегчённый вариант) или стопу. Корпус в одну линию, без провала таза.' },
    { code: 'pallof', name: 'Pallof press с резинкой', group_name: 'Спина и кор', place: 'зал/дом', equipment: 'резинка', is_cardio: 0,
      knee: 0, groin: 1, back: 1, scheme: '3 × 10 на сторону', sub: 'plank',
      how: 'Резинка закреплена сбоку на уровне груди. Выжать руки вперёд и удержать, не давая корпусу повернуться. Стоять устойчиво, ноги на ширине таза.' },
    { code: 'lat_pulldown', name: 'Тяга верхнего блока', group_name: 'Спина и кор', place: 'зал', equipment: 'блок', is_cardio: 0,
      knee: 0, groin: 0, back: 1, scheme: '3 × 10–12', sub: 'band_row',
      how: 'Хват шире плеч, тянуть к верху груди, лопатки свести. Корпус чуть отклонён, без раскачки.' },
    { code: 'band_row', name: 'Тяга резинки к поясу', group_name: 'Спина и кор', place: 'зал/дом', equipment: 'резинка', is_cardio: 0,
      knee: 0, groin: 1, back: 1, scheme: '3 × 12–15', sub: 'lat_pulldown',
      how: 'Резинка закреплена перед собой. Тянуть локти назад к поясу, лопатки свести. Таз и поясница неподвижны.' },
    { code: 'glute_bridge', name: 'Ягодичный мост', group_name: 'Ноги и колени', place: 'дом/зал', equipment: 'коврик', is_cardio: 0,
      knee: 1, groin: 0, back: 1, scheme: '3 × 12–15', sub: 'glute_bridge_band',
      how: 'Лёжа на спине, стопы под коленями. Поднять таз до прямой линии, задержка 1–2 с. Без прогиба в пояснице.' },
    // --- Ноги и колени ---
    { code: 'leg_press_limited', name: 'Жим ногами (ограниченная амплитуда)', group_name: 'Ноги и колени', place: 'зал', equipment: 'тренажёр', is_cardio: 0,
      knee: 2, groin: 1, back: 1, scheme: '3 × 10–12', sub: 'glute_bridge_band',
      how: 'Стопы на платформе, ноги НЕ выпрямлять до конца (колени чуть согнуты), глубину уменьшить — до угла ~90° и меньше. При хрусте/боли — стоп, замена.' },
    { code: 'leg_ext', name: 'Разгибание ног в тренажёре', group_name: 'Ноги и колени', place: 'зал', equipment: 'тренажёр', is_cardio: 0,
      knee: 2, groin: 0, back: 0, scheme: '3 × 12–15', sub: 'glute_bridge_band',
      how: 'Лёгкий вес, полная амплитуда без рывка, без фиксации в крайней точке. Боль в колене > 5 — заменить.' },
    { code: 'leg_curl', name: 'Сгибание ног в тренажёре', group_name: 'Ноги и колени', place: 'зал', equipment: 'тренажёр', is_cardio: 0,
      knee: 1, groin: 0, back: 0, scheme: '3 × 12–15', sub: 'hip_abduction_band',
      how: 'Плавный подъем и опускание, таз прижат. Работает задняя поверхность бедра — хороший противовес нагрузке на колено.' },
    { code: 'glute_bridge_band', name: 'Ягодичный мост с резинкой', group_name: 'Ноги и колени', place: 'дом/зал', equipment: 'резинка', is_cardio: 0,
      knee: 0, groin: 0, back: 1, scheme: '3 × 12–15', sub: 'glute_bridge',
      how: 'Резинка над коленями или на бёдрах. Поднять таз, колени слегка развести наружу, задержка 2 с.' },
    { code: 'hip_abduction_band', name: 'Отведения ног с резинкой', group_name: 'Ноги и колени', place: 'дом/зал', equipment: 'резинка', is_cardio: 0,
      knee: 0, groin: 2, back: 0, scheme: '3 × 12–15 на сторону', sub: 'glute_bridge',
      how: 'Резинка над стопами или на бёдрах. Отводить ногу в сторону небольшим диапазоном. Тянуть в паху — уменьшить амплитуду или заменить.' },
    // --- Руки и плечи ---
    { code: 'db_press', name: 'Жим гантелей лёжа', group_name: 'Руки и плечи', place: 'зал', equipment: 'гантели', is_cardio: 0,
      knee: 0, groin: 0, back: 1, scheme: '3 × 8–12', sub: 'band_fly',
      how: 'Лёжа на скамье, лопатки сведены. Опускать до уровня груди, выжимать без рывка. Ступни на полу.' },
    { code: 'bench_dips', name: 'Отжимания от скамьи', group_name: 'Руки и плечи', place: 'зал/дом', equipment: 'скамья', is_cardio: 0,
      knee: 1, groin: 0, back: 1, scheme: '3 × 8–12', sub: 'db_press',
      how: 'Ладони на краю скамьи, локти назад. Опускаться до комфортного угла, без боли в плече и коленях (ноги согнуты).' },
    { code: 'band_fly', name: 'Разведения с резинкой', group_name: 'Руки и плечи', place: 'дом/зал', equipment: 'резинка', is_cardio: 0,
      knee: 0, groin: 0, back: 0, scheme: '3 × 12–15', sub: 'db_press',
      how: 'Резинка за спиной или закреплена. Сводить руки перед грудью, локти чуть согнуты. Без рывка.' },
    { code: 'db_shoulder_press', name: 'Жим гантелей сидя', group_name: 'Руки и плечи', place: 'зал/дом', equipment: 'гантели', is_cardio: 0,
      knee: 0, groin: 0, back: 1, scheme: '3 × 8–12', sub: 'lateral_raise',
      how: 'Спина прижата к спинке, пресс напряжён. Выжимать вверх без прогиба в пояснице.' },
    { code: 'lateral_raise', name: 'Боковые подъёмы гантелей', group_name: 'Руки и плечи', place: 'зал/дом', equipment: 'гантели', is_cardio: 0,
      knee: 0, groin: 0, back: 0, scheme: '3 × 12–15', sub: 'band_fly',
      how: 'Лёгкие гантели, подъём до уровня плеч, локти чуть согнуты. Без раскачки корпусом.' },
    // --- Кардио ---
    { code: 'football', name: 'Футбол', group_name: 'Кардио', place: 'улица/зал', equipment: '—', is_cardio: 1,
      knee: 3, groin: 3, back: 1, scheme: 'игра', sub: 'walk',
      how: 'Перед игрой — разминка и мобильность 8–10 мин. Отмечайте пах до / во время / после игры.' },
    { code: 'run', name: 'Бег', group_name: 'Кардио', place: 'улица', equipment: 'кроссовки', is_cardio: 1,
      knee: 2, groin: 1, back: 1, scheme: '10–20 мин', sub: 'walk',
      how: 'Спокойный темп, мягкая постановка стопы. При боли в колене — перейти на ходьбу или эллипс.' },
    { code: 'bike', name: 'Велосипед / велотренажёр', group_name: 'Кардио', place: 'улица/зал', equipment: 'велосипед', is_cardio: 1,
      knee: 1, groin: 1, back: 0, scheme: '10–20 мин', sub: 'walk',
      how: 'Сиденье так, чтобы нога в нижней точке была чуть согнута. Спокойный каденс, без «стоячей» езды.' },
    { code: 'elliptical', name: 'Эллипс', group_name: 'Кардио', place: 'зал', equipment: 'тренажёр', is_cardio: 1,
      knee: 1, groin: 0, back: 0, scheme: '10–15 мин', sub: 'walk',
      how: 'Ровный темп, без резких ускорений. Хорошая замена бегу при чувствительных коленях.' },
    { code: 'walk', name: 'Ходьба 10–15 мин', group_name: 'Кардио', place: 'улица/дом', equipment: '—', is_cardio: 1,
      knee: 0, groin: 0, back: 0, scheme: '10–15 мин', sub: 'walk',
      how: 'Спокойный шаг, ровное дыхание. Подходит как разминка, заминка и кардио в дни отдыха.' },
    // --- Дом / мобильность ---
    { code: 'mobility', name: 'Мобильность (суставная гимнастика)', group_name: 'Дом и мобильность', place: 'дом', equipment: 'коврик', is_cardio: 0,
      knee: 0, groin: 0, back: 0, scheme: '8–10 мин', sub: 'walk',
      how: 'Круги плечами, тазом, наклоны без боли, «кошка-корова» в комфортной амплитуде, растяжка задней поверхности бедра.' }
  ];

  root.EXERCISES = EXERCISES;
  root.EX_BY_CODE = EXERCISES.reduce(function (m, e) { m[e.code] = e; return m; }, {});
  if (typeof module !== 'undefined' && module.exports) module.exports = { EXERCISES: EXERCISES, EX_BY_CODE: root.EX_BY_CODE };
})(typeof window !== 'undefined' ? window : globalThis);
