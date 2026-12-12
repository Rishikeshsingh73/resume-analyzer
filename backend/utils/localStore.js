const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

const EMPTY_STATE = () => ({
  users: [],
  companies: [],
  jobs: [],
  resumes: [],
  analyses: [],
  applications: [],
  otpVerifications: []
});

const ensureDataDir = () => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
};

const readState = () => {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial = EMPTY_STATE();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      companies: Array.isArray(parsed.companies) ? parsed.companies : [],
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      resumes: Array.isArray(parsed.resumes) ? parsed.resumes : [],
      analyses: Array.isArray(parsed.analyses) ? parsed.analyses : [],
      applications: Array.isArray(parsed.applications) ? parsed.applications : [],
      otpVerifications: Array.isArray(parsed.otpVerifications) ? parsed.otpVerifications : []
    };
  } catch (err) {
    return EMPTY_STATE();
  }
};

const writeState = (state) => {
  ensureDataDir();
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
};

const normalizeId = (val) => (val === undefined || val === null ? '' : String(val));

const getId = (doc) => normalizeId(doc?._id || doc?.id);

const findOne = (collection, predicate) => {
  const state = readState();
  const list = state[collection] || [];
  return list.find(predicate) || null;
};

const findAll = (collection, predicate = null) => {
  const state = readState();
  const list = state[collection] || [];
  return predicate ? list.filter(predicate) : list;
};

const insertOne = (collection, doc) => {
  const state = readState();
  const now = new Date().toISOString();
  const id = getId(doc);
  const record = {
    ...doc,
    _id: id,
    id,
    createdAt: doc.createdAt || now,
    updatedAt: doc.updatedAt || now
  };
  state[collection].push(record);
  writeState(state);
  return record;
};

const updateOne = (collection, predicate, updater) => {
  const state = readState();
  const list = state[collection] || [];
  const idx = list.findIndex(predicate);
  if (idx === -1) return null;
  const existing = list[idx];
  const patch = typeof updater === 'function' ? updater(existing) : updater;
  const updated = {
    ...existing,
    ...patch,
    _id: getId(existing),
    id: getId(existing),
    updatedAt: new Date().toISOString()
  };
  list[idx] = updated;
  writeState(state);
  return updated;
};

const updateMany = (collection, predicate, updater) => {
  const state = readState();
  const list = state[collection] || [];
  let count = 0;
  const now = new Date().toISOString();
  state[collection] = list.map((item) => {
    if (!predicate(item)) return item;
    count++;
    const patch = typeof updater === 'function' ? updater(item) : updater;
    return {
      ...item,
      ...patch,
      _id: getId(item),
      id: getId(item),
      updatedAt: now
    };
  });
  if (count > 0) writeState(state);
  return count;
};

const deleteOne = (collection, predicate) => {
  const state = readState();
  const list = state[collection] || [];
  const idx = list.findIndex(predicate);
  if (idx === -1) return null;
  const [removed] = list.splice(idx, 1);
  writeState(state);
  return removed;
};

const deleteMany = (collection, predicate) => {
  const state = readState();
  const list = state[collection] || [];
  const remaining = list.filter((item) => !predicate(item));
  const deletedCount = list.length - remaining.length;
  if (deletedCount > 0) {
    state[collection] = remaining;
    writeState(state);
  }
  return deletedCount;
};

module.exports = {
  DB_FILE,
  readState,
  writeState,
  normalizeId,
  getId,
  findOne,
  findAll,
  insertOne,
  updateOne,
  updateMany,
  deleteOne,
  deleteMany
};
