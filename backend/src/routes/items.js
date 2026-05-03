const express = require('express');
const fs = require('fs/promises');
const path = require('path');

const router = express.Router();
const DATA_PATH = path.join(__dirname, '../../../data/items.json');

async function readData() {
  const raw = await fs.readFile(DATA_PATH, 'utf-8');
  return JSON.parse(raw);
}

async function writeData(data) {
  await fs.writeFile(DATA_PATH, JSON.stringify(data, null, 2));
}

// GET /api/items?q=&page=&limit=
// Returns { items, total, page, limit }
router.get('/', async (req, res, next) => {
  try {
    const data = await readData();
    const { q } = req.query;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 500);

    let results = data;

    if (q) {
      const needle = q.toLowerCase();
      results = results.filter((item) => item.name.toLowerCase().includes(needle));
    }

    const total = results.length;
    const start = (page - 1) * limit;
    const items = results.slice(start, start + limit);

    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
});

// GET /api/items/:id
router.get('/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      const err = new Error('Invalid id');
      err.status = 400;
      throw err;
    }
    const data = await readData();
    const item = data.find((i) => i.id === id);
    if (!item) {
      const err = new Error('Item not found');
      err.status = 404;
      throw err;
    }
    res.json(item);
  } catch (err) {
    next(err);
  }
});

// POST /api/items
router.post('/', async (req, res, next) => {
  try {
    const { name, category, price } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      const err = new Error('name is required and must be a non-empty string');
      err.status = 400;
      throw err;
    }
    if (typeof category !== 'string' || !category.trim()) {
      const err = new Error('category is required and must be a non-empty string');
      err.status = 400;
      throw err;
    }
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      const err = new Error('price is required and must be a non-negative number');
      err.status = 400;
      throw err;
    }

    const data = await readData();
    const item = {
      id: Date.now(),
      name: name.trim(),
      category: category.trim(),
      price,
    };
    data.push(item);
    await writeData(data);
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports.DATA_PATH = DATA_PATH;
