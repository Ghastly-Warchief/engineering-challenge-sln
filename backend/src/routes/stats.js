const express = require('express');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { computeStats } = require('../utils/stats');

const router = express.Router();
const DATA_PATH = path.join(__dirname, '../../../data/items.json');

let cache = null;
let cacheMtimeMs = 0;
let watcher = null;

function invalidate() {
  cache = null;
  cacheMtimeMs = 0;
}

function ensureWatcher() {
  if (watcher) return;
  try {
    watcher = fs.watch(DATA_PATH, { persistent: false }, () => invalidate());
    watcher.on('error', () => {
      watcher = null;
    });
  } catch {
    // file may not exist yet — fall back to mtime check on every request
  }
}

async function getStats() {
  ensureWatcher();
  const stat = await fsp.stat(DATA_PATH);
  if (cache && stat.mtimeMs === cacheMtimeMs) {
    return cache;
  }
  const raw = await fsp.readFile(DATA_PATH, 'utf-8');
  const items = JSON.parse(raw);
  cache = computeStats(items);
  cacheMtimeMs = stat.mtimeMs;
  return cache;
}

router.get('/', async (req, res, next) => {
  try {
    const stats = await getStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports._invalidate = invalidate;
module.exports._closeWatcher = () => {
  if (watcher) {
    watcher.close();
    watcher = null;
  }
};
