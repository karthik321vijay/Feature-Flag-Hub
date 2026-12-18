const AuditLog = require('../models/AuditLog');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/pagination');

const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 25 });
  const filter = {};
  if (req.query.entityKey) filter.entityKey = String(req.query.entityKey).toLowerCase();
  const [data, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ data, page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) });
});

module.exports = { list };
