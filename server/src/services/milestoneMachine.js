// The only legal ways a milestone's status can change.
const TRANSITIONS = {
  start: { from: 'planned', to: 'in_progress', role: 'admin' },
  request_approval: { from: 'in_progress', to: 'awaiting_approval', role: 'admin' },
  approve: { from: 'awaiting_approval', to: 'approved', role: 'client' },
  request_changes: {
    from: 'awaiting_approval',
    to: 'changes_requested',
    role: 'client',
    commentRequired: true,
  },
  resume: { from: 'changes_requested', to: 'in_progress', role: 'admin' },
};

// Checks a move without touching the database.
// Order: unknown action, then wrong role, then wrong state.
function checkTransition(currentStatus, action, role) {
  // hasOwn stops names like "constructor" from being treated as actions
  if (!Object.hasOwn(TRANSITIONS, action)) {
    return { ok: false, code: 'UNKNOWN_ACTION', message: 'Unknown action' };
  }
  const t = TRANSITIONS[action];
  if (t.role !== role) {
    return {
      ok: false,
      code: 'WRONG_ROLE',
      message: t.role === 'admin' ? 'Only a Zalvantic admin can do this' : 'Only the client can do this',
    };
  }
  if (t.from !== currentStatus) {
    return {
      ok: false,
      code: 'ILLEGAL_STATE',
      message: `This milestone is "${currentStatus}", so "${action}" is not allowed`,
    };
  }
  return { ok: true, to: t.to, commentRequired: Boolean(t.commentRequired) };
}

module.exports = { TRANSITIONS, checkTransition };