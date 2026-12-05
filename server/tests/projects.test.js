require('dotenv').config({ quiet: true });
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Client = require('../src/models/Client');
const User = require('../src/models/User');
const Project = require('../src/models/Project');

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

let clientA, clientB, admin, userA, userB, projectA, projectB;

beforeAll(async () => {
  // A separate database, so the demo data is never touched
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'clientportal_test' });
  await Promise.all([Project.deleteMany({}), User.deleteMany({}), Client.deleteMany({})]);

  [clientA, clientB] = await Client.create([
    { name: 'Client A', company: 'Company A' },
    { name: 'Client B', company: 'Company B' },
  ]);
  [admin, userA, userB] = await User.create([
    { email: 'admin@test.test', passwordHash: 'x', role: 'admin' },
    { email: 'a@test.test', passwordHash: 'x', role: 'client', clientId: clientA._id },
    { email: 'b@test.test', passwordHash: 'x', role: 'client', clientId: clientB._id },
  ]);
  [projectA, projectB] = await Project.create([
    { clientId: clientA._id, name: 'Project A', startDate: new Date('2026-01-01') },
    { clientId: clientB._id, name: 'Project B', startDate: new Date('2026-01-01') },
  ]);
});

afterAll(async () => {
  await Promise.all([Project.deleteMany({}), User.deleteMany({}), Client.deleteMany({})]);
  await mongoose.disconnect();
});

describe('project data scoping', () => {
  test("client A cannot read client B's project", async () => {
    const res = await request(app)
      .get(`/api/projects/${projectB._id}`)
      .set('Authorization', `Bearer ${tokenFor(userA)}`);
    expect(res.status).toBe(404);
  });

  test('client A can read their own project', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectA._id}`)
      .set('Authorization', `Bearer ${tokenFor(userA)}`);
    expect(res.status).toBe(200);
    expect(res.body.project.name).toBe('Project A');
  });

  test("client A's list contains only their own projects", async () => {
    const res = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${tokenFor(userA)}`);
    expect(res.status).toBe(200);
    expect(res.body.projects).toHaveLength(1);
    expect(res.body.projects[0].name).toBe('Project A');
  });

  test("client A cannot update or delete client B's project", async () => {
    const put = await request(app)
      .put(`/api/projects/${projectB._id}`)
      .set('Authorization', `Bearer ${tokenFor(userA)}`)
      .send({ name: 'Hacked' });
    expect(put.status).toBe(403);
    const del = await request(app)
      .delete(`/api/projects/${projectB._id}`)
      .set('Authorization', `Bearer ${tokenFor(userA)}`);
    expect(del.status).toBe(403);
  });

  test('a request without a token is rejected', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(401);
  });

  test('admin can read every project', async () => {
    const res = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${tokenFor(admin)}`);
    expect(res.status).toBe(200);
    expect(res.body.projects).toHaveLength(2);
  });

  test('admin can create, update and delete a project', async () => {
    const auth = { Authorization: `Bearer ${tokenFor(admin)}` };
    const created = await request(app)
      .post('/api/projects')
      .set(auth)
      .send({ clientId: clientA._id.toString(), name: 'New Project', startDate: '2026-12-01' });
    expect(created.status).toBe(201);
    const id = created.body.project._id;

    const updated = await request(app).put(`/api/projects/${id}`).set(auth).send({ status: 'active' });
    expect(updated.status).toBe(200);
    expect(updated.body.project.status).toBe('active');

    const deleted = await request(app).delete(`/api/projects/${id}`).set(auth);
    expect(deleted.status).toBe(204);
  });
});