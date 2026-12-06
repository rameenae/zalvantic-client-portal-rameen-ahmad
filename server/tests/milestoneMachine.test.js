const { TRANSITIONS, checkTransition } = require('../src/services/milestoneMachine');

const STATUSES = ['planned', 'in_progress', 'awaiting_approval', 'approved', 'changes_requested'];
const ACTIONS = Object.keys(TRANSITIONS);
const ROLES = ['admin', 'client'];

describe('milestone state machine', () => {
  test('exactly the five legal moves are allowed and every other combination is rejected', () => {
    const legal = new Set([
      'planned|start|admin',
      'in_progress|request_approval|admin',
      'awaiting_approval|approve|client',
      'awaiting_approval|request_changes|client',
      'changes_requested|resume|admin',
    ]);
    for (const status of STATUSES) {
      for (const action of ACTIONS) {
        for (const role of ROLES) {
          const result = checkTransition(status, action, role);
          expect(result.ok).toBe(legal.has(`${status}|${action}|${role}`));
        }
      }
    }
  });

  test('a legal move returns the next status', () => {
    expect(checkTransition('planned', 'start', 'admin').to).toBe('in_progress');
    expect(checkTransition('awaiting_approval', 'approve', 'client').to).toBe('approved');
    expect(checkTransition('awaiting_approval', 'request_changes', 'client').to).toBe('changes_requested');
  });

  test('request_changes requires a comment, approve does not', () => {
    expect(checkTransition('awaiting_approval', 'request_changes', 'client').commentRequired).toBe(true);
    expect(checkTransition('awaiting_approval', 'approve', 'client').commentRequired).toBe(false);
  });

  test('unknown actions are rejected, including names like constructor', () => {
    for (const action of ['delete_everything', 'constructor', '__proto__', 'toString', '']) {
      const result = checkTransition('planned', action, 'admin');
      expect(result.ok).toBe(false);
      expect(result.code).toBe('UNKNOWN_ACTION');
    }
  });

  test('a wrong role is reported before a wrong state', () => {
    expect(checkTransition('planned', 'approve', 'admin').code).toBe('WRONG_ROLE');
    expect(checkTransition('planned', 'approve', 'client').code).toBe('ILLEGAL_STATE');
  });

  test('an approved milestone is final', () => {
    for (const action of ACTIONS) {
      for (const role of ROLES) {
        expect(checkTransition('approved', action, role).ok).toBe(false);
      }
    }
  });
});