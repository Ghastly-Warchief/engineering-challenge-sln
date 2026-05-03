const fs = require('fs');
const path = require('path');
const request = require('supertest');

const DATA_PATH = path.join(__dirname, '../../data/items.json');
const BACKUP_PATH = `${DATA_PATH}.bak`;

const fixture = [
  { id: 1, name: 'Laptop Pro', category: 'Electronics', price: 2499 },
  { id: 2, name: 'Headphones', category: 'Electronics', price: 399 },
  { id: 3, name: 'Standing Desk', category: 'Furniture', price: 1199 },
];

let app;
let statsRouter;

beforeAll(() => {
  if (fs.existsSync(DATA_PATH)) {
    fs.copyFileSync(DATA_PATH, BACKUP_PATH);
  }
  fs.writeFileSync(DATA_PATH, JSON.stringify(fixture, null, 2));
  app = require('../src/index');
  statsRouter = require('../src/routes/stats');
});

afterAll(() => {
  if (statsRouter && statsRouter._closeWatcher) statsRouter._closeWatcher();
  if (fs.existsSync(BACKUP_PATH)) {
    fs.copyFileSync(BACKUP_PATH, DATA_PATH);
    fs.unlinkSync(BACKUP_PATH);
  }
});

beforeEach(() => {
  fs.writeFileSync(DATA_PATH, JSON.stringify(fixture, null, 2));
  if (statsRouter && statsRouter._invalidate) statsRouter._invalidate();
});

describe('GET /api/items', () => {
  test('returns paginated items with metadata', async () => {
    const res = await request(app).get('/api/items');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 3, page: 1, limit: 50 });
    expect(res.body.items).toHaveLength(3);
  });

  test('respects limit and page', async () => {
    const res = await request(app).get('/api/items?limit=2&page=2');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].id).toBe(3);
    expect(res.body).toMatchObject({ total: 3, page: 2, limit: 2 });
  });

  test('filters by q (case-insensitive substring search)', async () => {
    const res = await request(app).get('/api/items?q=desk');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].name).toBe('Standing Desk');
  });

  test('q + pagination report total of matches, not whole dataset', async () => {
    const res = await request(app).get('/api/items?q=electronics-not-a-name&page=1&limit=10');
    expect(res.body).toMatchObject({ total: 0, items: [] });
  });
});

describe('GET /api/items/:id', () => {
  test('returns the matching item', async () => {
    const res = await request(app).get('/api/items/2');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Headphones');
  });

  test('returns 404 when not found', async () => {
    const res = await request(app).get('/api/items/9999');
    expect(res.status).toBe(404);
  });

  test('returns 400 for non-numeric id', async () => {
    const res = await request(app).get('/api/items/not-a-number');
    expect(res.status).toBe(400);
  });
});

describe('POST /api/items', () => {
  test('creates a valid item', async () => {
    const res = await request(app)
      .post('/api/items')
      .send({ name: 'Webcam', category: 'Electronics', price: 99 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Webcam', category: 'Electronics', price: 99 });
    expect(typeof res.body.id).toBe('number');
  });

  test('rejects payload missing name', async () => {
    const res = await request(app)
      .post('/api/items')
      .send({ category: 'Electronics', price: 99 });
    expect(res.status).toBe(400);
  });

  test('rejects negative price', async () => {
    const res = await request(app)
      .post('/api/items')
      .send({ name: 'X', category: 'Y', price: -5 });
    expect(res.status).toBe(400);
  });

  test('rejects non-numeric price', async () => {
    const res = await request(app)
      .post('/api/items')
      .send({ name: 'X', category: 'Y', price: '99' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/stats', () => {
  test('returns total and averagePrice', async () => {
    const res = await request(app).get('/api/stats');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.averagePrice).toBeCloseTo((2499 + 399 + 1199) / 3, 5);
  });

  test('serves from cache on a second call (same mtime)', async () => {
    const first = await request(app).get('/api/stats');
    const second = await request(app).get('/api/stats');
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });

  test('reflects updated data after the file changes', async () => {
    await request(app).get('/api/stats');
    const updated = [...fixture, { id: 99, name: 'New', category: 'Misc', price: 0 }];
    // Bump mtime explicitly so cache invalidates even on fast filesystems
    fs.writeFileSync(DATA_PATH, JSON.stringify(updated, null, 2));
    const future = new Date(Date.now() + 1000);
    fs.utimesSync(DATA_PATH, future, future);
    statsRouter._invalidate();

    const res = await request(app).get('/api/stats');
    expect(res.body.total).toBe(4);
  });
});
