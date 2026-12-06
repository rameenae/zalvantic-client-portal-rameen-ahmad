require('dotenv').config({ quiet: true });
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Client = require('../src/models/Client');
const User = require('../src/models/User');
const Project = require('../src/models/Project');
const Milestone = require('../src/models/Milestone');
const Comment = require('../src/models/Comment');
const AuditEntry = require('../src/models/AuditEntry');

jest.setTimeout(60000);

function tokenFor(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      clientId: user.clientId ? user.clientId.toString() : null,
    },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

let userA, projectA, projectB, m1, m2, m3, m4, mB, adminAuth, authA, authB;

const wipe = () =>
  Promise.all([
    AuditEntry.deleteMany({}),
    Comment.deleteMany({}),
    Milestone.deleteMany({}),
    Project.deleteMany({}),
    User.deleteMany({}),
    Client.deleteMany({}),
  ]);

const milestoneUrl = (project, m, suffix = '') =>
  `/api/projects/${project._id}/milestones/${m._id}${suffix}`;
const act = (project, m, auth, body) =>
  request(app).post(milestoneUrl(project, m, '/transition')).set(auth).send(body);
const statusOf = async (m) => (await Milestone.findById(m._id)).status;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'clientportal_test' });
  await wipe();

  const [clientA, clientB] = await Client.create([
    { name: 'Client A', company: 'Company A' },
    { name: 'Client B', company: 'Company B' },
  ]);
  const [admin, uA, userB] = await User.create([
    { email: 'admin@test.test', passwordHash: 'x', role: 'admin' },
    { email: 'a@test.test', passwordHash: 'x', role: 'client', clientId: clientA._id },
    { email: 'b@test.test', passwordHash: 'x', role: 'client', clientId: clientB._id },
  ]);
  userA = uA;
  [projectA, projectB] = await Project.create([
    { clientId: clientA._id, name: 'Project A', startDate: new Date('2026-01-01') },
    { clientId: clientB._id, name: 'Project B', startDate: new Date('2026-01-01') },
  ]);
  const due = new Date('2027-01-01');
  [m1, m2, m3, m4] = await Milestone.create([
    { projectId: projectA._id, title: 'Planned one', dueDate: due, status: 'planned', order: 0 },
    { projectId: projectA._id, title: 'Ready one', dueDate: due, status: 'awaiting_approval', order: 1 },
    { projectId: projectA._id, title: 'Ready two', dueDate: due, status: 'awaiting_approval', order: 2 },
    { projectId: projectA._id, title: 'Spare planned', dueDate: due, status: 'planned', order: 3 },
  ]);
  mB = await Milestone.create({
    projectId: projectB._id,
    title: 'B ready',
    dueDate: due,
    status: 'awaiting_approval',
    order: 0,
  });

  adminAuth = { Authorization: `Bearer ${tokenFor(admin)}` };
  authA = { Authorization: `Bearer ${tokenFor(userA)}` };
  authB = { Authorization: `Bearer ${tokenFor(userB)}` };
});

afterAll(async () => {
  await wipe();
  await mongoose.disconnect();
});

// These tests run in order and share state, so keep the order as it is.
describe('milestone approval flow', () => {
  test('admin moves a milestone through start and request approval', async () => {
    const start = await act(projectA, m1, adminAuth, { action: 'start' });
    expect(start.status).toBe(200);
    expect(start.body.milestone.status).toBe('in_progress');
    const ask = await act(projectA, m1, adminAuth, { action: 'request_approval' });
    expect(ask.status).toBe(200);
    expect(ask.body.milestone.status).toBe('awaiting_approval');
  });

  test('the client approves with a comment, and the comment and audit entry are saved', async () => {
    const res = await act(projectA, m2, authA, { action: 'approve', comment: 'Looks great' });
    expect(res.status).toBe(200);
    expect(res.body.milestone.status).toBe('approved');
    expect(res.body.progress).toEqual({ total: 4, approved: 1, percent: 25 });

    const comments = await Comment.find({ milestoneId: m2._id });
    expect(comments).toHaveLength(1);
    expect(comments[0].text).toBe('Looks great');

    const entry = await AuditEntry.findOne({ milestoneId: m2._id, action: 'approve' });
    expect(entry.actorId.toString()).toBe(userA._id.toString());
    expect(entry.actorRole).toBe('client');
    expect(entry.fromStatus).toBe('awaiting_approval');
    expect(entry.toStatus).toBe('approved');
    expect(entry.comment).toBe('Looks great');
    expect(entry.createdAt).toBeInstanceOf(Date);
  });

  test('requesting changes needs a comment', async () => {
    const without = await act(projectA, m3, authA, { action: 'request_changes' });
    expect(without.status).toBe(400);
    expect(await statusOf(m3)).toBe('awaiting_approval');

    const withComment = await act(projectA, m3, authA, {
      action: 'request_changes',
      comment: 'Please change the logo',
    });
    expect(withComment.status).toBe(200);
    expect(withComment.body.milestone.status).toBe('changes_requested');
  });

  test('admin resumes work after changes were requested', async () => {
    const res = await act(projectA, m3, adminAuth, { action: 'resume' });
    expect(res.status).toBe(200);
    expect(res.body.milestone.status).toBe('in_progress');
  });

  test('illegal changes are rejected and nothing changes', async () => {
    // wrong state (m3 is in_progress now)
    expect((await act(projectA, m3, authA, { action: 'approve' })).status).toBe(409);
    expect((await act(projectA, m3, adminAuth, { action: 'start' })).status).toBe(409);
    // the client cannot approve a planned milestone
    expect((await act(projectA, m4, authA, { action: 'approve' })).status).toBe(409);
    // an admin cannot jump a planned milestone forward
    expect((await act(projectA, m4, adminAuth, { action: 'request_approval' })).status).toBe(409);
    // an admin cannot approve on the client's behalf
    expect((await act(projectA, m4, adminAuth, { action: 'approve' })).status).toBe(403);
    expect((await act(projectA, m1, adminAuth, { action: 'approve' })).status).toBe(403);
    // a client cannot start work
    expect((await act(projectA, m4, authA, { action: 'start' })).status).toBe(403);
    // unknown actions
    expect((await act(projectA, m4, adminAuth, { action: 'delete_everything' })).status).toBe(400);
    expect((await act(projectA, m4, adminAuth, { action: 'constructor' })).status).toBe(400);

    expect(await statusOf(m4)).toBe('planned');
    expect(await statusOf(m1)).toBe('awaiting_approval');
    expect(await statusOf(m3)).toBe('in_progress');
  });

  test('an approved milestone is final', async () => {
    expect((await act(projectA, m2, authA, { action: 'approve' })).status).toBe(409);
    expect((await act(projectA, m2, adminAuth, { action: 'resume' })).status).toBe(409);
    expect((await act(projectA, m2, authA, { action: 'request_changes', comment: 'Too late' })).status).toBe(409);
    expect(await statusOf(m2)).toBe('approved');
  });

  test('the normal edit route cannot change the status', async () => {
    const res = await request(app)
      .put(milestoneUrl(projectA, m4))
      .set(adminAuth)
      .send({ status: 'approved', title: 'Renamed' });
    expect(res.status).toBe(200);
    expect(res.body.milestone.title).toBe('Renamed');
    expect(res.body.milestone.status).toBe('planned');
    expect(await statusOf(m4)).toBe('planned');
  });

  test("client B cannot act on client A's milestones, and client A cannot act on B's", async () => {
    expect((await act(projectA, m1, authB, { action: 'approve' })).status).toBe(404);
    expect((await act(projectB, mB, authA, { action: 'approve' })).status).toBe(404);
    expect(await statusOf(m1)).toBe('awaiting_approval');
    expect(await statusOf(mB)).toBe('awaiting_approval');
  });

  test('a request without a token is rejected', async () => {
    const res = await request(app).post(milestoneUrl(projectA, m1, '/transition')).send({ action: 'approve' });
    expect(res.status).toBe(401);
  });

  test("the project's client can read the history, and other clients cannot", async () => {
    const res = await request(app).get(`/api/projects/${projectA._id}/audit`).set(authA);
    expect(res.status).toBe(200);
    const actions = res.body.entries.map((e) => e.action);
    expect(actions).toEqual(
      expect.arrayContaining(['start', 'request_approval', 'approve', 'request_changes', 'resume'])
    );
    expect(res.body.entries.every((e) => e.actor && e.actor.email)).toBe(true);

    const other = await request(app).get(`/api/projects/${projectA._id}/audit`).set(authB);
    expect(other.status).toBe(404);
  });

  test('deleting a comment is recorded in the history', async () => {
    const posted = await request(app)
      .post(`/api/projects/${projectA._id}/comments`)
      .set(authA)
      .send({ text: 'Oops, wrong project' });
    expect(posted.status).toBe(201);

    const deleted = await request(app)
      .delete(`/api/projects/${projectA._id}/comments/${posted.body.comment._id}`)
      .set(adminAuth);
    expect(deleted.status).toBe(204);

    const history = await request(app).get(`/api/projects/${projectA._id}/audit`).set(adminAuth);
    const entry = history.body.entries.find((e) => e.action === 'comment_deleted');
    expect(entry).toBeDefined();
    expect(entry.actor.role).toBe('admin');
  });
});