// Tiny JSON-file store for OAuth tokens and received workouts.
// Fine for development; swap for a real database before production.
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'store.json');

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return { connection: null, workouts: [] };
  }
}

function save(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

module.exports = {
  getConnection() {
    return load().connection;
  },
  setConnection(connection) {
    const data = load();
    data.connection = connection;
    save(data);
  },
  clearConnection() {
    const data = load();
    data.connection = null;
    save(data);
  },
  addWorkout(workout) {
    const data = load();
    data.workouts = [workout, ...data.workouts.filter((w) => w.id !== workout.id)].slice(0, 50);
    save(data);
  },
  getWorkout(id) {
    return load().workouts.find((w) => w.id === id) || null;
  },
  updateWorkout(id, fields) {
    const data = load();
    data.workouts = data.workouts.map((w) => (w.id === id ? { ...w, ...fields } : w));
    save(data);
  },
  listWorkouts() {
    return load().workouts;
  },
};
