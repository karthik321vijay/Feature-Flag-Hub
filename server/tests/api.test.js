const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

const app = require('../src/app');
const { flagCache } = require('../src/services/cache');

let mongod;
let admin; // { token }
let viewer;

const auth = (t) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) {
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: `ffh_test_${Date.now()}` });
  } else {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  }
  await mongoose.connection.dropDatabase();
  await mongoose.syncIndexes();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('auth', () => {
  test('first registered user is admin, second is viewer', async () => {
    const a = await request(app).post('/api/auth/register').send({ name: 'Ada', email: 'ada@test.com', password: 'password123' });
    expect(a.status).toBe(201);
    expect(a.body.user.role).toBe('admin');
    expect(a.body.user.passwordHash).toBeUndefined();
    admin = { token: a.body.token };

    const v = await request(app).post('/api/auth/register').send({ name: 'Vik', email: 'vik@test.com', password: 'password123' });
    expect(v.body.user.role).toBe('viewer');
    viewer = { token: v.body.token };
  });

  test('rejects invalid input with field-level details', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['email', 'name', 'password']);
  });

  test('rejects duplicate email with 409', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Ada Two', email: 'ada@test.com', password: 'password123' });
    expect(res.status).toBe(409);
  });

  test('login works and wrong password is 401', async () => {
    const ok = await request(app).post('/api/auth/login').send({ email: 'ada@test.com', password: 'password123' });
    expect(ok.status).toBe(200);
    const bad = await request(app).post('/api/auth/login').send({ email: 'ada@test.com', password: 'wrong-password' });
    expect(bad.status).toBe(401);
  });

  test('protected routes need a valid token', async () => {
    expect((await request(app).get('/api/flags')).status).toBe(401);
    expect((await request(app).get('/api/flags').set(auth('garbage'))).status).toBe(401);
  });
});

describe('flags CRUD and roles', () => {
  test('admin creates a flag, key is validated and unique', async () => {
    const res = await request(app).post('/api/flags').set(auth(admin.token))
      .send({ key: 'one-tap-reorder', name: 'One-tap reorder', description: 'Reorder button' });
    expect(res.status).toBe(201);
    expect(res.body.flag.environments.prod.enabled).toBe(false);

    const dup = await request(app).post('/api/flags').set(auth(admin.token)).send({ key: 'one-tap-reorder', name: 'Again' });
    expect(dup.status).toBe(409);

    const badKey = await request(app).post('/api/flags').set(auth(admin.token)).send({ key: 'Bad Key!', name: 'Bad' });
    expect(badKey.status).toBe(400);
  });

  test('viewer can read but not write', async () => {
    expect((await request(app).get('/api/flags').set(auth(viewer.token))).status).toBe(200);
    const res = await request(app).post('/api/flags').set(auth(viewer.token)).send({ key: 'nope', name: 'Nope' });
    expect(res.status).toBe(403);
    const importRes = await request(app).post('/api/flags/import').set(auth(viewer.token)).send({ version: 1, flags: [] });
    expect(importRes.status).toBe(403);
  });

  test('list supports search and pagination', async () => {
    await request(app).post('/api/flags').set(auth(admin.token)).send({ key: 'dark-mode', name: 'Dark mode' });
    const all = await request(app).get('/api/flags?limit=1').set(auth(admin.token));
    expect(all.body.total).toBe(2);
    expect(all.body.pages).toBe(2);
    expect(all.body.data).toHaveLength(1);
    const found = await request(app).get('/api/flags?search=dark').set(auth(admin.token));
    expect(found.body.data.map((f) => f.key)).toEqual(['dark-mode']);
  });

  test('imports valid flags and skips existing and duplicate keys', async () => {
    const config = {
      enabled: true,
      rolloutPercentage: 25,
      rules: [{ attribute: 'country', operator: 'equals', value: 'IN' }],
    };
    const payload = {
      version: 1,
      flags: [
        {
          key: 'one-tap-reorder',
          name: 'Replacement name must be ignored',
          environments: { dev: config, staging: config, prod: config },
        },
        {
          key: 'imported-feature',
          name: 'Imported feature',
          environments: { dev: config, staging: config, prod: config },
        },
        {
          key: 'imported-feature',
          name: 'Duplicate entry',
          environments: { dev: config, staging: config, prod: config },
        },
      ],
    };
    const res = await request(app).post('/api/flags/import').set(auth(admin.token)).send(payload);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ imported: 1, skipped: 2 });
    expect(res.body.skippedKeys).toEqual(expect.arrayContaining(['one-tap-reorder', 'imported-feature']));

    const existing = await request(app).get('/api/flags/one-tap-reorder').set(auth(admin.token));
    expect(existing.body.flag.name).toBe('One-tap reorder');
    const imported = await request(app).get('/api/flags/imported-feature').set(auth(admin.token));
    expect(imported.body.flag.environments.prod.rolloutPercentage).toBe(25);
    expect(imported.body.flag.createdBy).toBe('ada@test.com');
  });

  test('exports all flags without database-only fields and rejects invalid imports', async () => {
    const exported = await request(app).get('/api/flags/export').set(auth(viewer.token));
    expect(exported.status).toBe(200);
    expect(exported.body.version).toBe(1);
    expect(exported.body.flags.map((f) => f.key)).toEqual(expect.arrayContaining(['one-tap-reorder', 'imported-feature']));
    expect(exported.body.flags[0]).not.toHaveProperty('_id');
    expect(exported.body.flags[0]).not.toHaveProperty('createdBy');

    const invalid = await request(app).post('/api/flags/import').set(auth(admin.token))
      .send({ version: 1, flags: [{ key: 'bad key', name: 'Invalid', environments: {} }] });
    expect(invalid.status).toBe(400);
    expect((await request(app).get('/api/flags/bad-key').set(auth(admin.token))).status).toBe(404);
    await request(app).delete('/api/flags/imported-feature').set(auth(admin.token));
  });

  test('unknown flag is 404', async () => {
    expect((await request(app).get('/api/flags/missing').set(auth(admin.token))).status).toBe(404);
  });

  test('environment update validates input', async () => {
    const put = (body, env = 'prod') => request(app).put(`/api/flags/one-tap-reorder/environments/${env}`).set(auth(admin.token)).send(body);
    expect((await put({ rolloutPercentage: 150 })).status).toBe(400);
    expect((await put({ rolloutPercentage: 12.5 })).status).toBe(400);
    expect((await put({})).status).toBe(400);
    expect((await put({ rules: [{ attribute: 'email', operator: 'in', value: 'single' }] })).status).toBe(400);
    expect((await put({ enabled: true }, 'qa')).status).toBe(400);
  });
});

describe('evaluation end to end', () => {
  let key;

  test('configure prod: 100% on with a rule, then create an API key', async () => {
    const put = await request(app).put('/api/flags/one-tap-reorder/environments/prod').set(auth(admin.token))
      .send({ enabled: true, rolloutPercentage: 20, rules: [{ attribute: 'email', operator: 'ends_with', value: '@quickbite.com' }] });
    expect(put.status).toBe(200);
    expect(put.body.flag.environments.prod.rolloutPercentage).toBe(20);

    const created = await request(app).post('/api/keys').set(auth(admin.token)).send({ name: 'QuickBite prod', environment: 'prod' });
    expect(created.status).toBe(201);
    expect(created.body.key).toMatch(/^ffh_prod_/);
    key = created.body.key;

    const list = await request(app).get('/api/keys').set(auth(admin.token));
    expect(JSON.stringify(list.body)).not.toContain(key); // plain key and hash never listed
    expect(list.body.data[0].keyHash).toBeUndefined();
  });

  test('requires a valid API key', async () => {
    expect((await request(app).post('/api/evaluate').send({ flag: 'one-tap-reorder' })).status).toBe(401);
    expect((await request(app).post('/api/evaluate').set('x-api-key', 'bad').send({ flag: 'one-tap-reorder' })).status).toBe(401);
  });

  test('rule match, rollout and determinism', async () => {
    const call = (user) => request(app).post('/api/evaluate').set('x-api-key', key).send({ flag: 'one-tap-reorder', user });
    const staff = await call({ id: 'x', email: 'dev@quickbite.com' });
    expect(staff.body).toMatchObject({ enabled: true, reason: 'RULE_MATCH', environment: 'prod' });

    const a = await call({ id: 'user_4821', email: 'ravi@gmail.com' });
    const b = await call({ id: 'user_4821', email: 'ravi@gmail.com' });
    expect(a.body.enabled).toBe(b.body.enabled);
    expect(['ROLLOUT_IN', 'ROLLOUT_OUT']).toContain(a.body.reason);
  });

  test('key cannot evaluate another environment; unknown flag is 404', async () => {
    const wrong = await request(app).post('/api/evaluate').set('x-api-key', key).send({ flag: 'one-tap-reorder', environment: 'dev', user: { id: '1' } });
    expect(wrong.status).toBe(403);
    const missing = await request(app).post('/api/evaluate').set('x-api-key', key).send({ flag: 'nope', user: { id: '1' } });
    expect(missing.status).toBe(404);
  });

  test('bulk evaluation returns every active flag', async () => {
    const res = await request(app).post('/api/evaluate/all').set('x-api-key', key).send({ user: { id: 'u1', email: 'dev@quickbite.com' } });
    expect(res.status).toBe(200);
    expect(res.body.flags['one-tap-reorder']).toBe(true);
    expect(res.body.flags['dark-mode']).toBe(false);
  });

  test('kill switch takes effect immediately (cache invalidated) and revive restores', async () => {
    const call = () => request(app).post('/api/evaluate').set('x-api-key', key).send({ flag: 'one-tap-reorder', user: { id: 'x', email: 'dev@quickbite.com' } });
    expect((await call()).body.enabled).toBe(true);

    await request(app).post('/api/flags/one-tap-reorder/kill').set(auth(admin.token)).send({ killed: true });
    const killed = await call();
    expect(killed.body).toMatchObject({ enabled: false, reason: 'KILLED' });

    await request(app).post('/api/flags/one-tap-reorder/kill').set(auth(admin.token)).send({ killed: false });
    expect((await call()).body.enabled).toBe(true);
  });

  test('config changes are visible even when the flag was cached', async () => {
    flagCache.clear();
    const call = () => request(app).post('/api/evaluate').set('x-api-key', key).send({ flag: 'one-tap-reorder', user: { id: 'u9' } });
    await request(app).put('/api/flags/one-tap-reorder/environments/prod').set(auth(admin.token)).send({ rolloutPercentage: 100 });
    expect((await call()).body.enabled).toBe(true);
    await request(app).put('/api/flags/one-tap-reorder/environments/prod').set(auth(admin.token)).send({ rolloutPercentage: 0, rules: [] });
    expect((await call()).body.enabled).toBe(false);
  });

  test('revoked key stops working', async () => {
    const list = await request(app).get('/api/keys').set(auth(admin.token));
    const id = list.body.data[0]._id;
    expect((await request(app).delete(`/api/keys/${id}`).set(auth(admin.token))).status).toBe(200);
    const res = await request(app).post('/api/evaluate').set('x-api-key', key).send({ flag: 'one-tap-reorder', user: { id: '1' } });
    expect(res.status).toBe(401);
  });

  test('playground reports the bucket', async () => {
    const res = await request(app).post('/api/playground/evaluate').set(auth(viewer.token))
      .send({ flag: 'one-tap-reorder', environment: 'prod', user: { id: 'u1' } });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('reason');
  });
});

describe('audit log and stats', () => {
  test('every change is recorded with before and after values', async () => {
    const res = await request(app).get('/api/audit?entityKey=one-tap-reorder&limit=100').set(auth(viewer.token));
    const actions = res.body.data.map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['CREATE', 'UPDATE_PROD', 'KILL', 'REVIVE']));
    const update = res.body.data.find((e) => e.action === 'UPDATE_PROD');
    expect(update.before).toHaveProperty('rolloutPercentage');
    expect(update.after).toHaveProperty('rolloutPercentage');
    expect(update.actor).toBe('ada@test.com');
  });

  test('stats summary aggregates evaluations', async () => {
    await new Promise((r) => setTimeout(r, 300)); // let fire-and-forget counters land
    const res = await request(app).get('/api/stats/summary').set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.flags.total).toBe(2);
    const total = res.body.evaluationsLast7Days.reduce((n, d) => n + d.enabled + d.disabled, 0);
    expect(total).toBeGreaterThan(0);
    expect(res.body.topFlags[0].flagKey).toBe('one-tap-reorder');
  });
});

describe('archive and delete', () => {
  test('archived flags are off, hidden from the list and cannot be edited', async () => {
    await request(app).post('/api/flags/dark-mode/archive').set(auth(admin.token)).send({ archived: true });
    const list = await request(app).get('/api/flags').set(auth(admin.token));
    expect(list.body.data.map((f) => f.key)).not.toContain('dark-mode');
    const edit = await request(app).put('/api/flags/dark-mode/environments/dev').set(auth(admin.token)).send({ enabled: true });
    expect(edit.status).toBe(409);
  });

  test('admin can delete, viewer cannot, malformed JSON gives 400', async () => {
    expect((await request(app).delete('/api/flags/dark-mode').set(auth(viewer.token))).status).toBe(403);
    expect((await request(app).delete('/api/flags/dark-mode').set(auth(admin.token))).status).toBe(204);
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{oops');
    expect(bad.status).toBe(400);
  });
});
