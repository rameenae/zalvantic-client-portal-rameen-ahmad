const Milestone = require('../models/Milestone');

const EMPTY_PROGRESS = { total: 0, approved: 0, percent: 0 };

// Returns a Map: projectId (string) -> { total, approved, percent }
async function progressFor(projectIds) {
  const rows = await Milestone.aggregate([
    { $match: { projectId: { $in: projectIds } } },
    {
      $group: {
        _id: '$projectId',
        total: { $sum: 1 },
        approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
      },
    },
  ]);

  const map = new Map();
  for (const row of rows) {
    map.set(row._id.toString(), {
      total: row.total,
      approved: row.approved,
      percent: Math.round((row.approved / row.total) * 100),
    });
  }
  return map;
}

module.exports = { progressFor, EMPTY_PROGRESS };