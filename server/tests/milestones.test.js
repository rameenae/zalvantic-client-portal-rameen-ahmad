require('dotenv').config({ quiet: true });
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Client = require('../src/models/Client');
const User = require('../src/models/User');
const Project = require('../src/models/Project');
const Milestone = require('../src/models/Milestone');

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

let admin, userA, projectA, projectB, m1, m2, mB, adminAuth, clientAuth;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'clientportal_test' });
  await Promise.all([
    Milestone.deleteMany({}),
    Project.deleteMany({}),
    User.deleteMany({}),
    Client.deleteMany({}),
  ]);

  const [clientA, clientB] = await Client.create([
    { name: 'Client A', company: 'Company A' },
    { name: 'Client B', company: 'Company B' },
  ]);
  [admin, userA] = await User.create([
    { email: 'admin@test.test', passwordHash: 'x', role: 'admin' },
    { email: 'a@test.test', passwordHash: 'x', role: 'client', clientId: clientA._id },
  ]);
  [projectA, projectB] = await Project.create([
    { clientId: clientA._id, name: 'Project A', startDate: new Date('2026-01-01') },
    { clientId: clientB._id, name: 'Project B', startDate: new Date('2026-01-01') },
  ]);
  [m1, m2, mB] = await Milestone.create([
    { projectId: projectA._id, title: 'Design', dueDate: new Date('2026-12-20'), order: 0 },
    { projectId: projectA._id, title: 'Build', dueDate: new Date('2027-01-10'), order: 1 },
    { projectId: projectB._id, title: 'Secret', dueDate: new Date('2027-01-10'), order: 0 },
  ]);

  adminAuth = { Authorization: `Bearer ${tokenFor(admin)}` };
  clientAuth = { Authorization: `Bearer ${tokenFor(userA)}` };
});

afterAll(async () => {
  await Promise.all([
    Milestone.deleteMany({}),
    Project.deleteMany({}),
    User.deleteMany({}),
    Client.deleteMany({}),
  ]);
  await mongoose.disconnect();
});

// These tests run in order and share state, so keep the order as it is.
describe('milestones', () => {
  test('client A can list milestones of their own project', async () => {
    const res = await request(app).get(`/api/projects/${projectA._id}/milestones`).set(clientAuth);
    expect(res.status).toBe(200);
    expect(res.body.milestones.map((m) => m.title)).toEqual(['Design', 'Build']);
  });

  test("client A cannot read client B's milestones", async () => {
    const res = await request(app).get(`/api/projects/${projectB._id}/milestones`).set(clientAuth);
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('Secret');
  });

  test('a client cannot create, update, delete or reorder milestones', async () => {
    const base = `/api/projects/${projectA._id}/milestones`;
    const post = await request(app).post(base).set(clientAuth).send({ title: 'X', dueDate: '2027-01-01' });
    const put = await request(app).put(`${base}/${m1._id}`).set(clientAuth).send({ status: 'approved' });
    const del = await request(app).delete(`${base}/${m1._id}`).set(clientAuth);
    const reorder = await request(app).put(`${base}/reorder`).set(clientAuth).send({ ids: [] });
    expect([post.status, put.status, del.status, reorder.status]).toEqual([403, 403, 403, 403]);
  });

  test('a request without a token is rejected', async () => {
    const res = await request(app).get(`/api/projects/${projectA._id}/milestones`);
    expect(res.status).toBe(401);
  });

    test('progress updates when a milestone changes status', async () => {
    const before = await request(app).get(`/api/projects/${projectA._id}`).set(clientAuth);
    expect(before.body.project.progress).toEqual({ total: 2, approved: 0, percent: 0 });

    // The legal path: start, request approval, then the client approves
    const url = `/api/projects/${projectA._id}/milestones/${m1._id}/transition`;
    await request(app).post(url).set(adminAuth).send({ action: 'start' });
    await request(app).post(url).set(adminAuth).send({ action: 'request_approval' });
    const approved = await request(app).post(url).set(clientAuth).send({ action: 'approve' });
    expect(approved.status).toBe(200);
    expect(approved.body.progress.percent).toBe(50);

    const after = await request(app).get(`/api/projects/${projectA._id}`).set(clientAuth);
    expect(after.body.project.progress).toEqual({ total: 2, approved: 1, percent: 50 });
  });
  
  test('a project without milestones has 0% progress', async () => {
    const res = await request(app).get(`/api/projects/${projectB._id}`).set(adminAuth);
    expect(res.body.project.progress.total).toBe(1);
    const created = await Project.create({
      clientId: projectB.clientId,
      name: 'Empty',
      startDate: new Date('2026-01-01'),
    });
    const empty = await request(app).get(`/api/projects/${created._id}`).set(adminAuth);
    expect(empty.body.project.progress).toEqual({ total: 0, approved: 0, percent: 0 });
  });

  test('admin can reorder milestones', async () => {
    const base = `/api/projects/${projectA._id}/milestones`;
    const res = await request(app)
      .put(`${base}/reorder`)
      .set(adminAuth)
      .send({ ids: [m2._id.toString(), m1._id.toString()] });
    expect(res.status).toBe(200);
    expect(res.body.milestones.map((m) => m.title)).toEqual(['Build', 'Design']);

    const list = await request(app).get(base).set(clientAuth);
    expect(list.body.milestones.map((m) => m.title)).toEqual(['Build', 'Design']);
  });

  test('reorder rejects an incomplete or wrong list of ids', async () => {
    const base = `/api/projects/${projectA._id}/milestones`;
    const partial = await request(app).put(`${base}/reorder`).set(adminAuth).send({ ids: [m1._id.toString()] });
    expect(partial.status).toBe(400);
    const foreign = await request(app)
      .put(`${base}/reorder`)
      .set(adminAuth)
      .send({ ids: [m1._id.toString(), mB._id.toString()] });
    expect(foreign.status).toBe(400);
  });

  test('admin can create and delete a milestone', async () => {
    const base = `/api/projects/${projectA._id}/milestones`;
    const created = await request(app).post(base).set(adminAuth).send({ title: 'Launch', dueDate: '2027-02-01' });
    expect(created.status).toBe(201);
    expect(created.body.milestone.status).toBe('planned');
    expect(created.body.progress.total).toBe(3);

    const deleted = await request(app).delete(`${base}/${created.body.milestone._id}`).set(adminAuth);
    expect(deleted.status).toBe(204);
  });
});