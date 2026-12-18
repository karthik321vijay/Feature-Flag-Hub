const Flag = require('../models/Flag');
const ApiKey = require('../models/ApiKey');
const EvaluationStat = require('../models/EvaluationStat');
const asyncHandler = require('../utils/asyncHandler');

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

const summary = asyncHandler(async (req, res) => {
  const since = daysAgo(6);

  const [flagCounts, activeKeys, perDay, perFlag] = await Promise.all([
    Flag.aggregate([
      { $group: {
        _id: null,
        total: { $sum: 1 },
        archived: { $sum: { $cond: ['$archived', 1, 0] } },
        killed: { $sum: { $cond: ['$killed', 1, 0] } },
      } },
    ]),
    ApiKey.countDocuments({ revoked: false }),
    EvaluationStat.aggregate([
      { $match: { day: { $gte: since } } },
      { $group: { _id: '$day', enabled: { $sum: '$enabledCount' }, disabled: { $sum: '$disabledCount' } } },
      { $sort: { _id: 1 } },
    ]),
    EvaluationStat.aggregate([
      { $match: { day: { $gte: since } } },
      { $group: { _id: '$flagKey', enabled: { $sum: '$enabledCount' }, disabled: { $sum: '$disabledCount' } } },
      { $addFields: { total: { $add: ['$enabled', '$disabled'] } } },
      { $sort: { total: -1 } },
      { $limit: 5 },
    ]),
  ]);

  const counts = flagCounts[0] || { total: 0, archived: 0, killed: 0 };
  res.json({
    flags: { total: counts.total, active: counts.total - counts.archived, archived: counts.archived, killed: counts.killed },
    activeApiKeys: activeKeys,
    evaluationsLast7Days: perDay.map((d) => ({ day: d._id, enabled: d.enabled, disabled: d.disabled })),
    topFlags: perFlag.map((f) => ({ flagKey: f._id, enabled: f.enabled, disabled: f.disabled, total: f.total })),
  });
});

module.exports = { summary };
