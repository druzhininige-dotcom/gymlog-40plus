/* GymLog 40+ — слой данных: SQLite (sql.js, WASM) + сохранение файла БД в IndexedDB.
   Таблицы: users, exercises, workouts, sets, symptoms, notes, nutrition. Каждый подход сохраняется сразу. */
(function (root) {
  var SQL = null, db = null, ready = false;
  var IDB_NAME = 'gymlog40plus-db', STORE = 'files', KEY = 'gymlog.sqlite';

  var SCHEMA = [
    "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, age INTEGER, weight_kg REAL, height_cm REAL, sex TEXT, allergies TEXT, restrictions TEXT, mode TEXT DEFAULT 'A', football_days TEXT DEFAULT '[]', hard_after_football INTEGER DEFAULT 0, created_at TEXT);",
    "CREATE TABLE IF NOT EXISTS exercises (id INTEGER PRIMARY KEY, code TEXT UNIQUE, name TEXT, group_name TEXT, place TEXT, equipment TEXT, is_cardio INTEGER DEFAULT 0, knee_load INTEGER DEFAULT 0, groin_load INTEGER DEFAULT 0, back_load INTEGER DEFAULT 0, scheme TEXT, substitute_code TEXT, how_to TEXT);",
    "CREATE TABLE IF NOT EXISTS workouts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER DEFAULT 1, date TEXT, type TEXT, focus TEXT, template TEXT, status TEXT DEFAULT 'planned', duration_min INTEGER, note TEXT, feel_after_football INTEGER, hard_after INTEGER DEFAULT 0, replaced TEXT DEFAULT '{}', created_at TEXT);",
    "CREATE TABLE IF NOT EXISTS sets (id INTEGER PRIMARY KEY AUTOINCREMENT, workout_id INTEGER, exercise_id INTEGER, set_no INTEGER, weight REAL, reps INTEGER, rpe REAL, created_at TEXT);",
    "CREATE TABLE IF NOT EXISTS symptoms (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER DEFAULT 1, date TEXT, workout_id INTEGER, phase TEXT, knees INTEGER, groin INTEGER, back INTEGER, swelling INTEGER, swelling_time TEXT, allergy_note TEXT, note TEXT);",
    "CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER DEFAULT 1, date TEXT, workout_id INTEGER, text TEXT);",
    "CREATE TABLE IF NOT EXISTS nutrition (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER DEFAULT 1, date TEXT, water_ml INTEGER, protein_g INTEGER, salt_level TEXT, wellbeing INTEGER, allergy_note TEXT, note TEXT);",
    "CREATE TABLE IF NOT EXISTS week_plans (week_start TEXT PRIMARY KEY, gym_count INTEGER, updated_at TEXT);",
    "CREATE TABLE IF NOT EXISTS day_plans (date TEXT PRIMARY KEY, kind TEXT, updated_at TEXT);",
    "CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);",
    "CREATE INDEX IF NOT EXISTS idx_sets_workout ON sets(workout_id);",
    "CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(date);",
    "CREATE INDEX IF NOT EXISTS idx_symptoms_date ON symptoms(date);"
  ];

  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(IDB_NAME, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idbGet() {
    return idb().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction(STORE, 'readonly');
        var rq = tx.objectStore(STORE).get(KEY);
        rq.onsuccess = function () { res(rq.result || null); };
        rq.onerror = function () { rej(rq.error); };
      });
    });
  }
  function idbPut(u8) {
    return idb().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(u8, KEY);
        tx.oncomplete = function () { res(true); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }

  function all(sql, params) {
    var stmt = db.prepare(sql);
    try { stmt.bind(params || []); } catch (e) { stmt.free(); throw e; }
    var out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    stmt.free();
    return out;
  }
  function one(sql, params) { return all(sql, params)[0] || null; }
  function persist() { var bytes = db.export(); return idbPut(bytes); }
  async function run(sql, params) { db.run(sql, params || []); await persist(); }
  async function insert(sql, params) { db.run(sql, params || []); var id = one('SELECT last_insert_rowid() AS id').id; await persist(); return id; }

  function nowIso() { return new Date().toISOString(); }
  function todayISO() { return root.GymLogic.iso(new Date()); }

  async function init() {
    if (ready) return true;
    if (typeof initSqlJs !== 'function') throw new Error('sql-wasm.js не загружен');
    SQL = await initSqlJs({ locateFile: function (f) { return 'vendor/' + f; } });
    var bytes = await idbGet();
    if (bytes) {
      try { db = new SQL.Database(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)); }
      catch (e) { db = new SQL.Database(); }
    } else {
      db = new SQL.Database();
    }
    SCHEMA.forEach(function (s) { db.run(s); });
    if (!one('SELECT COUNT(*) AS n FROM exercises').n || one('SELECT COUNT(*) AS n FROM exercises').n !== root.EXERCISES.length) {
      db.run('DELETE FROM exercises');
      root.EXERCISES.forEach(function (e, i) {
        db.run('INSERT INTO exercises (id, code, name, group_name, place, equipment, is_cardio, knee_load, groin_load, back_load, scheme, substitute_code, how_to) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
          [i + 1, e.code, e.name, e.group_name, e.place, e.equipment, e.is_cardio, e.knee, e.groin, e.back, e.scheme, e.sub, e.how]);
      });
    }
    await persist();
    ready = true;
    return true;
  }

  // ---------- профиль ----------
  async function getProfile() {
    var r = one('SELECT * FROM users ORDER BY id LIMIT 1');
    if (r) r.football_days = JSON.parse(r.football_days || '[]');
    return r;
  }
  async function saveProfile(p) {
    var days = JSON.stringify(p.football_days || []);
    var cur = one('SELECT id FROM users ORDER BY id LIMIT 1');
    if (cur) {
      await run('UPDATE users SET name=?, age=?, weight_kg=?, height_cm=?, sex=?, allergies=?, restrictions=?, mode=?, football_days=?, hard_after_football=? WHERE id=?',
        [p.name || '', p.age || null, p.weight_kg || null, p.height_cm || null, p.sex || 'м', p.allergies || '', p.restrictions || '', p.mode || 'A', days, p.hard_after_football ? 1 : 0, cur.id]);
      return cur.id;
    }
    return await insert('INSERT INTO users (name, age, weight_kg, height_cm, sex, allergies, restrictions, mode, football_days, hard_after_football, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      [p.name || '', p.age || null, p.weight_kg || null, p.height_cm || null, p.sex || 'м', p.allergies || '', p.restrictions || '', p.mode || 'A', days, p.hard_after_football ? 1 : 0, nowIso()]);
  }

  // ---------- упражнения ----------
  function listExercises() { return all('SELECT * FROM exercises ORDER BY id'); }
  function exerciseById(id) { return one('SELECT * FROM exercises WHERE id=?', [id]); }
  function exerciseByCode(code) { return one('SELECT * FROM exercises WHERE code=?', [code]); }

  // ---------- тренировки ----------
  async function createWorkout(o) {
    return await insert('INSERT INTO workouts (user_id, date, type, focus, template, status, duration_min, note, replaced, created_at) VALUES (1,?,?,?,?,?,?,?,?,?)',
      [o.date, o.type, o.focus || '', o.template || '', 'planned', null, '', '{}', nowIso()]);
  }
  function getWorkout(id) {
    var w = one('SELECT * FROM workouts WHERE id=?', [id]);
    if (!w) return null;
    w.replaced = JSON.parse(w.replaced || '{}');
    w.sets = all('SELECT s.*, e.code AS exercise_code, e.name AS exercise_name, e.group_name FROM sets s JOIN exercises e ON e.id = s.exercise_id WHERE s.workout_id=? ORDER BY s.exercise_id, s.set_no, s.id', [id]);
    w.symptoms = all('SELECT * FROM symptoms WHERE workout_id=? ORDER BY id', [id]);
    return w;
  }
  async function updateWorkout(id, f) {
    var keys = Object.keys(f); if (!keys.length) return;
    var sql = 'UPDATE workouts SET ' + keys.map(function (k) { return k + '=?'; }).join(', ') + ' WHERE id=?';
    await run(sql, keys.map(function (k) { return f[k]; }).concat([id]));
  }
  async function deleteWorkout(id) {
    db.run('DELETE FROM sets WHERE workout_id=?', [id]);
    db.run('DELETE FROM symptoms WHERE workout_id=?', [id]);
    db.run('DELETE FROM workouts WHERE id=?', [id]);
    await persist();
  }
  function workoutsInRange(from, to, type) {
    var sql = "SELECT * FROM workouts WHERE date >= ? AND date <= ?";
    var p = [from, to];
    if (type) { sql += ' AND type=?'; p.push(type); }
    return all(sql + ' ORDER BY date DESC, id DESC', p);
  }
  function listWorkouts(limit) {
    var sql = "SELECT w.*, (SELECT COUNT(*) FROM sets s WHERE s.workout_id=w.id) AS sets_count, (SELECT COALESCE(SUM(s.weight*s.reps),0) FROM sets s WHERE s.workout_id=w.id) AS volume, (SELECT ROUND(AVG(s.rpe),1) FROM sets s WHERE s.workout_id=w.id AND s.rpe IS NOT NULL) AS avg_rpe FROM workouts w ORDER BY w.date DESC, w.id DESC";
    if (limit) sql += ' LIMIT ' + Number(limit);
    return all(sql);
  }
  function countGymBefore(date) {
    var r = one("SELECT COUNT(*) AS n FROM workouts WHERE type='gym' AND date < ? AND status='done'", [date]);
    return r ? r.n : 0;
  }
  function hardAfterDates() {
    return all("SELECT date FROM workouts WHERE type='football' AND hard_after=1").map(function (r) { return r.date; });
  }
  function workoutOnDate(date) { return one('SELECT * FROM workouts WHERE date=? ORDER BY id DESC LIMIT 1', [date]); }

  // ---------- подходы ----------
  async function addSet(workoutId, exerciseCode, setNo, weight, reps, rpe) {
    var ex = exerciseByCode(exerciseCode);
    if (!ex) throw new Error('нет упражнения ' + exerciseCode);
    return await insert('INSERT INTO sets (workout_id, exercise_id, set_no, weight, reps, rpe, created_at) VALUES (?,?,?,?,?,?,?)',
      [workoutId, ex.id, setNo, Number(weight) || 0, Number(reps) || 0, (rpe === '' || rpe == null) ? null : Number(rpe), nowIso()]);
  }
  async function deleteSet(id) { await run('DELETE FROM sets WHERE id=?', [id]); }

  // история по упражнению: лучшие подходы по датам
  function exerciseHistory(code, limit) {
    var rows = all("SELECT w.date, w.id AS workout_id, MAX(CASE WHEN s.weight>0 THEN s.weight*(1.0+s.reps/30.0) ELSE s.reps END) AS best, MAX(s.weight) AS max_weight, SUM(s.weight*s.reps) AS volume, ROUND(AVG(s.rpe),1) AS avg_rpe, COUNT(*) AS sets FROM sets s JOIN workouts w ON w.id=s.workout_id JOIN exercises e ON e.id=s.exercise_id WHERE e.code=? GROUP BY w.id ORDER BY w.date DESC LIMIT ?", [code, limit || 10]);
    return rows;
  }
  function lastSetOfCode(code) {
    return one("SELECT s.*, w.date FROM sets s JOIN workouts w ON w.id=s.workout_id JOIN exercises e ON e.id=s.exercise_id WHERE e.code=? AND w.date <= ? AND s.weight >= 0 ORDER BY w.date DESC, s.id DESC LIMIT 1", [code, todayISO()]);
  }

  // ---------- симптомы / заметки / питание ----------
  async function saveSymptom(o) {
    var ex = one('SELECT id FROM symptoms WHERE workout_id IS ? AND date=? AND phase=?', [o.workout_id == null ? null : o.workout_id, o.date, o.phase]);
    var vals = [o.knees == null || o.knees === '' ? null : Number(o.knees), o.groin == null || o.groin === '' ? null : Number(o.groin), o.back == null || o.back === '' ? null : Number(o.back), o.swelling == null || o.swelling === '' ? null : Number(o.swelling), o.swelling_time || '', o.allergy_note || '', o.note || ''];
    if (ex) {
      await run('UPDATE symptoms SET knees=?, groin=?, back=?, swelling=?, swelling_time=?, allergy_note=?, note=? WHERE id=?', vals.concat([ex.id]));
      return ex.id;
    }
    return await insert('INSERT INTO symptoms (user_id, date, workout_id, phase, knees, groin, back, swelling, swelling_time, allergy_note, note) VALUES (1,?,?,?,?,?,?,?,?,?,?)',
      [o.date, o.workout_id == null ? null : o.workout_id, o.phase, vals[0], vals[1], vals[2], vals[3], vals[4], vals[5], vals[6]]);
  }
  function listSymptoms(from, to) { return all('SELECT * FROM symptoms WHERE date >= ? AND date <= ? ORDER BY date DESC, id DESC', [from, to]); }
  function symptomsOfWorkout(id) { return all('SELECT * FROM symptoms WHERE workout_id=? ORDER BY id', [id]); }

  async function addNote(o) { return await insert('INSERT INTO notes (user_id, date, workout_id, text) VALUES (1,?,?,?)', [o.date, o.workout_id == null ? null : o.workout_id, o.text]); }
  function listNotes(limit) { return all('SELECT * FROM notes ORDER BY date DESC, id DESC' + (limit ? ' LIMIT ' + Number(limit) : '')); }

  async function saveNutrition(o) {
    return await insert('INSERT INTO nutrition (user_id, date, water_ml, protein_g, salt_level, wellbeing, allergy_note, note) VALUES (1,?,?,?,?,?,?,?)',
      [o.date, o.water_ml == null ? null : Number(o.water_ml), o.protein_g == null ? null : Number(o.protein_g), o.salt_level || '', o.wellbeing == null ? null : Number(o.wellbeing), o.allergy_note || '', o.note || '']);
  }
  function listNutrition(limit) { return all('SELECT * FROM nutrition ORDER BY date DESC, id DESC' + (limit ? ' LIMIT ' + Number(limit) : '')); }
  async function deleteNutrition(id) { await run('DELETE FROM nutrition WHERE id=?', [id]); }

  // ---------- гибкий график: сколько тренировок в зале на неделе ----------
  // week_plans: одна строка на неделю (week_start = понедельник). Нет строки — берётся
  // последняя выбранная ранее, а если её нет — значение режима (A: 2, B: 3).
  // История тренировок, рекорды и отчёт от этой настройки не зависят и не меняются.
  function listWeekPlans() { return all('SELECT week_start, gym_count FROM week_plans ORDER BY week_start'); }
  async function setWeekGyms(weekStartIso, n) {
    await run('INSERT INTO week_plans (week_start, gym_count, updated_at) VALUES (?,?,?) ON CONFLICT(week_start) DO UPDATE SET gym_count=excluded.gym_count, updated_at=excluded.updated_at',
      [weekStartIso, Math.max(1, Math.min(6, Math.round(Number(n)))), nowIso()]);
    await persist();
  }
  function weekGymCount(weekStartIso, defaultCount) {
    var rows = listWeekPlans();
    if (root.GymLogic && root.GymLogic.weekGymCountFrom) return root.GymLogic.weekGymCountFrom(rows, weekStartIso, defaultCount);
    return defaultCount;
  }

  // ---------- ручная сетка дней: какой день что ----------
  // day_plans: одна строка на дату, kind = football | gym | cardio | home | rest.
  // Строки нет — день строится автоматически (planWeek).
  function listDayPlans(from, to) { return all('SELECT date, kind FROM day_plans WHERE date >= ? AND date <= ? ORDER BY date', [from, to]); }
  function dayPlansMap(from, to) {
    var m = {};
    listDayPlans(from, to).forEach(function (r) { m[r.date] = r.kind; });
    return m;
  }
  async function setDayPlan(date, kind) {
    await run('INSERT INTO day_plans (date, kind, updated_at) VALUES (?,?,?) ON CONFLICT(date) DO UPDATE SET kind=excluded.kind, updated_at=excluded.updated_at', [date, kind, nowIso()]);
    await persist();
  }
  async function clearDayPlan(date) { await run('DELETE FROM day_plans WHERE date=?', [date]); await persist(); }

  // ---------- экспорт / импорт ----------
  function exportData() {
    var p = one('SELECT * FROM users ORDER BY id LIMIT 1') || {};
    var out = {
      app: 'GymLog 40+', version: '1.2', exported_at: nowIso(),
      week_plans: listWeekPlans(),
      day_plans: listDayPlans('0000-01-01', '9999-12-31'),
      profile: {
        name: p.name || '', age: p.age || null, weight_kg: p.weight_kg || null, height_cm: p.height_cm || null, sex: p.sex || 'м',
        allergies: p.allergies || '', restrictions: p.restrictions || '', mode: p.mode || 'A',
        football_days: JSON.parse(p.football_days || '[]'), hard_after_football: !!p.hard_after_football, created_at: p.created_at || ''
      },
      exercises: all('SELECT code, name, group_name, place, equipment, is_cardio, knee_load, groin_load, back_load, scheme, substitute_code AS substitute, how_to FROM exercises ORDER BY id'),
      workouts: [],
      symptoms: all("SELECT date, workout_id, phase, knees, groin, back, swelling, swelling_time, allergy_note, note FROM symptoms ORDER BY date, id"),
      notes: all('SELECT date, workout_id, text FROM notes ORDER BY date, id'),
      nutrition: all('SELECT date, water_ml, protein_g, salt_level, wellbeing, allergy_note, note FROM nutrition ORDER BY date, id')
    };
    var ws = all('SELECT * FROM workouts ORDER BY date, id');
    out.workouts = ws.map(function (w) {
      var sets = all('SELECT s.set_no, e.code AS exercise_code, s.weight, s.reps, s.rpe FROM sets s JOIN exercises e ON e.id=s.exercise_id WHERE s.workout_id=? ORDER BY s.exercise_id, s.set_no, s.id', [w.id]);
      return { id: w.id, date: w.date, type: w.type, focus: w.focus, template: w.template, status: w.status, duration_min: w.duration_min, note: w.note || '', feel_after_football: w.feel_after_football, hard_after: !!w.hard_after, replaced: JSON.parse(w.replaced || '{}'), sets: sets };
    });
    return out;
  }

  async function wipe() {
    ['sets', 'symptoms', 'notes', 'nutrition', 'week_plans', 'day_plans', 'workouts', 'users'].forEach(function (t) { db.run('DELETE FROM ' + t); });
    await persist();
  }

  async function importData(data) {
    await wipe();
    var p = data.profile || {};
    await saveProfile({
      name: p.name, age: p.age, weight_kg: p.weight_kg, height_cm: p.height_cm, sex: p.sex, allergies: p.allergies, restrictions: p.restrictions,
      mode: p.mode || 'A', football_days: p.football_days || [], hard_after_football: !!p.hard_after_football
    });
    var exId = {};
    root.EXERCISES.forEach(function (e, i) { exId[e.code] = i + 1; });
    var mapId = {};
    for (var i = 0; i < (data.workouts || []).length; i++) {
      var w = data.workouts[i];
      var nid = await insert('INSERT INTO workouts (user_id, date, type, focus, template, status, duration_min, note, feel_after_football, hard_after, replaced, created_at) VALUES (1,?,?,?,?,?,?,?,?,?,?,?)',
        [w.date, w.type, w.focus || '', w.template || '', w.status || 'done', w.duration_min || null, w.note || '', w.feel_after_football == null ? null : w.feel_after_football, w.hard_after ? 1 : 0, JSON.stringify(w.replaced || {}), nowIso()]);
      mapId[w.id] = nid;
      for (var k = 0; k < (w.sets || []).length; k++) {
        var s = w.sets[k];
        if (!exId[s.exercise_code]) continue;
        db.run('INSERT INTO sets (workout_id, exercise_id, set_no, weight, reps, rpe, created_at) VALUES (?,?,?,?,?,?,?)', [nid, exId[s.exercise_code], s.set_no || 1, s.weight || 0, s.reps || 0, s.rpe == null ? null : s.rpe, nowIso()]);
      }
    }
    for (var j = 0; j < (data.symptoms || []).length; j++) {
      var y = data.symptoms[j];
      db.run('INSERT INTO symptoms (user_id, date, workout_id, phase, knees, groin, back, swelling, swelling_time, allergy_note, note) VALUES (1,?,?,?,?,?,?,?,?,?,?)',
        [y.date, y.workout_id == null ? null : (mapId[y.workout_id] || null), y.phase, y.knees == null ? null : y.knees, y.groin == null ? null : y.groin, y.back == null ? null : y.back, y.swelling == null ? null : y.swelling, y.swelling_time || '', y.allergy_note || '', y.note || '']);
    }
    for (var n = 0; n < (data.notes || []).length; n++) {
      db.run('INSERT INTO notes (user_id, date, workout_id, text) VALUES (1,?,?,?)', [data.notes[n].date, data.notes[n].workout_id == null ? null : (mapId[data.notes[n].workout_id] || null), data.notes[n].text || '']);
    }
    for (var q = 0; q < (data.nutrition || []).length; q++) {
      var nu = data.nutrition[q];
      db.run('INSERT INTO nutrition (user_id, date, water_ml, protein_g, salt_level, wellbeing, allergy_note, note) VALUES (1,?,?,?,?,?,?,?)',
        [nu.date, nu.water_ml == null ? null : nu.water_ml, nu.protein_g == null ? null : nu.protein_g, nu.salt_level || '', nu.wellbeing == null ? null : nu.wellbeing, nu.allergy_note || '', nu.note || '']);
    }
    for (var wp = 0; wp < (data.week_plans || []).length; wp++) {
      var wpr = data.week_plans[wp];
      if (!wpr || !wpr.week_start) continue;
      db.run('INSERT INTO week_plans (week_start, gym_count, updated_at) VALUES (?,?,?)', [wpr.week_start, Math.max(1, Math.min(6, Math.round(Number(wpr.gym_count) || 2))), nowIso()]);
    }
    var okKinds = ['football', 'gym', 'cardio', 'home', 'rest'];
    for (var dp = 0; dp < (data.day_plans || []).length; dp++) {
      var dpr = data.day_plans[dp];
      if (!dpr || !dpr.date || okKinds.indexOf(dpr.kind) < 0) continue;
      db.run('INSERT INTO day_plans (date, kind, updated_at) VALUES (?,?,?)', [dpr.date, dpr.kind, nowIso()]);
    }
    await persist();
    return true;
  }

  root.GymDB = {
    init: init, getProfile: getProfile, saveProfile: saveProfile,
    listExercises: listExercises, exerciseByCode: exerciseByCode, exerciseById: exerciseById,
    createWorkout: createWorkout, getWorkout: getWorkout, updateWorkout: updateWorkout, deleteWorkout: deleteWorkout,
    workoutsInRange: workoutsInRange, listWorkouts: listWorkouts, countGymBefore: countGymBefore, hardAfterDates: hardAfterDates, workoutOnDate: workoutOnDate,
    addSet: addSet, deleteSet: deleteSet, exerciseHistory: exerciseHistory, lastSetOfCode: lastSetOfCode,
    saveSymptom: saveSymptom, listSymptoms: listSymptoms, symptomsOfWorkout: symptomsOfWorkout,
    addNote: addNote, listNotes: listNotes, saveNutrition: saveNutrition, listNutrition: listNutrition, deleteNutrition: deleteNutrition,
    listWeekPlans: listWeekPlans, setWeekGyms: setWeekGyms, weekGymCount: weekGymCount,
    listDayPlans: listDayPlans, dayPlansMap: dayPlansMap, setDayPlan: setDayPlan, clearDayPlan: clearDayPlan,
    exportData: exportData, importData: importData, wipe: wipe,
    _raw: function (sql, params) { return all(sql, params); }
  };
})(window);
