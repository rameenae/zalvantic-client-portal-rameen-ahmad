const AuditEntry = require('../models/AuditEntry');

// actor is req.user: { id, role, clientId }
function record({
  projectId,
  milestoneId = null,
  milestoneTitle = '',
  actor,
  action,
  fromStatus = null,
  toStatus = null,
  comment = '',
  note = '',
}) {
  return AuditEntry.create({
    projectId,
    milestoneId,
    milestoneTitle,
    actorId: actor.id,
    actorRole: actor.role,
    action,
    fromStatus,
    toStatus,
    comment,
    note,
  });
}

module.exports = { record };