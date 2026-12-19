const Flag = require('../models/Flag');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/pagination');
const audit = require('../services/auditService');
const { invalidate } = require('../services/flagService');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const envSnapshot = (flag, env) => JSON.parse(JSON.stringify(flag.environments[env]));
const PORTABLE_FLAG_FIELDS = ['key', 'name', 'description', 'archived', 'killed', 'environments'];

async function findFlagOr404(key) {
  const flag = await Flag.findOne({ key: String(key).toLowerCase() });
  if (!flag) throw ApiError.notFound(`Flag "${key}" does not exist`);
  return flag;
}

const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};
  if (req.query.archived === 'true') filter.archived = true;
  else if (req.query.archived !== 'all') filter.archived = false;
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search).slice(0, 60)), 'i');
    filter.$or = [{ key: rx }, { name: rx }];
  }
  const [data, total] = await Promise.all([
    Flag.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    Flag.countDocuments(filter),
  ]);
  res.json({ data, page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) });
});

const exportAll = asyncHandler(async (req, res) => {
  const flags = await Flag.find().sort({ key: 1 }).select(`${PORTABLE_FLAG_FIELDS.join(' ')} -_id`).lean();
  res.json({ version: 1, flags });
});

const importMany = asyncHandler(async (req, res) => {
  const flags = req.body.flags;
  const operations = [];
  const operationKeys = [];
  const seen = new Set();
  const skippedKeys = new Set();

  for (const flag of flags) {
    if (seen.has(flag.key)) {
      skippedKeys.add(flag.key);
      continue;
    }
    seen.add(flag.key);
    operations.push({
      updateOne: {
        filter: { key: flag.key },
        update: { $setOnInsert: { ...flag, createdBy: req.user.email } },
        upsert: true,
      },
    });
    operationKeys.push(flag.key);
  }

  const result = await Flag.bulkWrite(operations);
  const createdKeys = new Set(
    Object.keys(result.upsertedIds || {}).map((index) => operationKeys[index])
  );
  const imported = [...createdKeys];
  for (const key of seen) {
    if (!createdKeys.has(key)) skippedKeys.add(key);
  }

  for (const key of imported) invalidate(key);
  await Promise.all(imported.map((key) => audit.record({
    entityKey: key,
    action: 'CREATE',
    after: { source: 'JSON import' },
    actor: req.user.email,
  })));

  res.status(201).json({
    imported: imported.length,
    skipped: flags.length - imported.length,
    skippedKeys: [...skippedKeys],
  });
});

const getOne = asyncHandler(async (req, res) => {
  res.json({ flag: await findFlagOr404(req.params.key) });
});

const create = asyncHandler(async (req, res) => {
  const flag = await Flag.create({ ...req.body, createdBy: req.user.email });
  await audit.record({ entityKey: flag.key, action: 'CREATE', after: { name: flag.name }, actor: req.user.email });
  res.status(201).json({ flag });
});

const updateDetails = asyncHandler(async (req, res) => {
  const flag = await findFlagOr404(req.params.key);
  const before = { name: flag.name, description: flag.description };
  Object.assign(flag, req.body);
  await flag.save();
  invalidate(flag.key);
  await audit.record({
    entityKey: flag.key, action: 'UPDATE_DETAILS', before,
    after: { name: flag.name, description: flag.description }, actor: req.user.email,
  });
  res.json({ flag });
});

const updateEnvironment = asyncHandler(async (req, res) => {
  const { env } = req.params;
  if (!['dev', 'staging', 'prod'].includes(env)) throw ApiError.badRequest('Environment must be dev, staging or prod');
  const flag = await findFlagOr404(req.params.key);
  if (flag.archived) throw ApiError.conflict('Archived flags cannot be changed. Restore the flag first.');

  const before = envSnapshot(flag, env);
  Object.assign(flag.environments[env], req.body);
  flag.markModified(`environments.${env}`);
  await flag.save();
  invalidate(flag.key);
  await audit.record({
    entityKey: flag.key, action: `UPDATE_${env.toUpperCase()}`, before,
    after: envSnapshot(flag, env), actor: req.user.email,
  });
  res.json({ flag });
});

const setKilled = asyncHandler(async (req, res) => {
  const flag = await findFlagOr404(req.params.key);
  const before = { killed: flag.killed };
  flag.killed = req.body.killed;
  await flag.save();
  invalidate(flag.key);
  await audit.record({
    entityKey: flag.key, action: flag.killed ? 'KILL' : 'REVIVE', before, after: { killed: flag.killed }, actor: req.user.email,
  });
  res.json({ flag });
});

const setArchived = asyncHandler(async (req, res) => {
  const flag = await findFlagOr404(req.params.key);
  const before = { archived: flag.archived };
  flag.archived = req.body.archived;
  await flag.save();
  invalidate(flag.key);
  await audit.record({
    entityKey: flag.key, action: flag.archived ? 'ARCHIVE' : 'RESTORE', before, after: { archived: flag.archived }, actor: req.user.email,
  });
  res.json({ flag });
});

const remove = asyncHandler(async (req, res) => {
  const flag = await findFlagOr404(req.params.key);
  await flag.deleteOne();
  invalidate(flag.key);
  await audit.record({ entityKey: flag.key, action: 'DELETE', before: { name: flag.name }, actor: req.user.email });
  res.status(204).end();
});

module.exports = { list, exportAll, importMany, getOne, create, updateDetails, updateEnvironment, setKilled, setArchived, remove };
