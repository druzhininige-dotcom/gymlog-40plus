// Собирает примеры выгрузки из демо-данных: deliverables/export.json, CSV (4 файла), report.json.
// Запуск: node scripts/make_exports.js [YYYY-MM-DD]
const fs = require('fs');
const path = require('path');
const L = require('../app/js/logic.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'deliverables');
fs.mkdirSync(OUT, { recursive: true });

const today = process.argv[2] || new Date().toISOString().slice(0, 10);
const data = L.buildDemoData(today);
const from = L.addDays(today, -29);

const json = JSON.stringify(data, null, 2);
fs.writeFileSync(path.join(OUT, 'export.json'), json, 'utf8');

const csv = L.buildCsv(data);
Object.keys(csv).forEach(function (k) {
  fs.writeFileSync(path.join(OUT, 'gymlog_' + k + '.csv'), csv[k], 'utf8');
});

const rep = L.buildReport(data, from, today);
fs.writeFileSync(path.join(OUT, 'report_' + from + '_' + today + '.json'), JSON.stringify(rep, null, 2), 'utf8');

console.log('today=' + today + ' workouts=' + data.workouts.length + ' sets=' + data.workouts.reduce(function (a, w) { return a + (w.sets ? w.sets.length : 0); }, 0));
console.log('symptoms=' + data.symptoms.length + ' nutrition=' + data.nutrition.length + ' notes=' + data.notes.length);
console.log('report: exercises=' + (rep.exercises ? rep.exercises.length : '?') + ' avg_rpe=' + JSON.stringify(rep.avg_rpe));
console.log('written: export.json, gymlog_{sets,workouts,symptoms,nutrition}.csv, report_' + from + '_' + today + '.json');
