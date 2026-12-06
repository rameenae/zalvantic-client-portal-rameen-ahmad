require('dotenv').config({ quiet: true });
const os = require('os');
const path = require('path');
const fs = require('fs');

// Uploads in tests go to a temporary folder, not your real uploads folder
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'portal-test-uploads');

const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Client = require('../src/models/Client');
const User = require('../src/models/User');
const Project = require('../src/models/Project');
const Milestone = require('../src/models/Milestone');
const Comment = require('../src/models/Comment');
const File = require('../src/models/File');

jest.setTimeout(60000);

const UPLOAD_DIR = process.env.UPLOAD_DIR;
const filesOnDisk = () => fs.readdirSync(UPLOAD_DIR).length;
const PDF = Buffer.from('%PDF-1.4\n% test file\n');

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

let projectA, milestoneA, milestoneB, adminAuth, authA, authB;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'clientportal_test' });
  const wipe = () =>
    Promise.all([
      File.deleteMany({}),
      Comment.deleteMany({}),
      Milestone.deleteMany({}),
      Project.deleteMany({}),
      User.deleteMany({}),
      Client.deleteMany({}),
    ]);
  await wipe();

  const [clientA, clientB] = await Client.create([
    { name: 'Client A', company: 'Company A' },
    { name: 'Client B', company: 'Company B' },
  ]);
  const [admin, userA, userB] = await User.create([
    { email: 'admin@test.test', passwordHash: 'x', role: 'admin' },
    { email: 'a@test.test', passwordHash: 'x', role: 'client', clientId: clientA._id },
    { email: 'b@test.test', passwordHash: 'x', role: 'client', clientId: clientB._id },
  ]);
  const [pA, projectB] = await Project.create([
    { clientId: clientA._id, name: 'Project A', startDate: new Date('2026-01-01') },
    { clientId: clientB._id, name: 'Project B', startDate: new Date('2026-01-01') },
  ]);
  projectA = pA;
  [milestoneA, milestoneB] = await Milestone.create([
    { projectId: projectA._id, title: 'Design', dueDate: new Date('2027-01-01') },
    { projectId: projectB._id, title: 'Other', dueDate: new Date('2027-01-01') },
  ]);

  adminAuth = { Authorization: `Bearer ${tokenFor(admin)}` };
  authA = { Authorization: `Bearer ${tokenFor(userA)}` };
  authB = { Authorization: `Bearer ${tokenFor(userB)}` };
});

afterAll(async () => {
  await Promise.all([
    File.deleteMany({}),
    Comment.deleteMany({}),
    Milestone.deleteMany({}),
    Project.deleteMany({}),
    User.deleteMany({}),
    Client.deleteMany({}),
  ]);
  fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
  await mongoose.disconnect();
});

// These tests run in order and share state, so keep the order as it is.
describe('comments', () => {
  let commentFromA, commentFromAdmin;
  const base = () => `/api/projects/${projectA._id}/comments`;

  test('a client can comment on their own project', async () => {
    const res = await request(app).post(base()).set(authA).send({ text: 'Hello team' });
    expect(res.status).toBe(201);
    expect(res.body.comment.text).toBe('Hello team');
    expect(res.body.comment.author.email).toBe('a@test.test');
    commentFromA = res.body.comment;
  });

  test('admin can reply and the client sees both comments in order', async () => {
    const reply = await request(app).post(base()).set(adminAuth).send({ text: 'Hi, thanks!' });
    expect(reply.status).toBe(201);
    commentFromAdmin = reply.body.comment;

    const list = await request(app).get(base()).set(authA);
    expect(list.status).toBe(200);
    expect(list.body.comments.map((c) => c.text)).toEqual(['Hello team', 'Hi, thanks!']);
  });

  test('a comment can be attached to a milestone of the same project', async () => {
    const res = await request(app)
      .post(base())
      .set(authA)
      .send({ text: 'About the design', milestoneId: milestoneA._id.toString() });
    expect(res.status).toBe(201);
    expect(res.body.comment.milestoneId).toBe(milestoneA._id.toString());
  });

  test("a milestone from another client's project is rejected", async () => {
    const res = await request(app)
      .post(base())
      .set(authA)
      .send({ text: 'Sneaky', milestoneId: milestoneB._id.toString() });
    expect(res.status).toBe(400);
  });

  test('an empty comment is rejected', async () => {
    const res = await request(app).post(base()).set(authA).send({ text: '   ' });
    expect(res.status).toBe(400);
  });

  test("client B cannot read or write comments on client A's project", async () => {
    const read = await request(app).get(base()).set(authB);
    const write = await request(app).post(base()).set(authB).send({ text: 'Hi' });
    expect([read.status, write.status]).toEqual([404, 404]);
  });

  test('a request without a token is rejected', async () => {
    const res = await request(app).get(base());
    expect(res.status).toBe(401);
  });

  test("a client cannot delete someone else's comment, but admin can delete any", async () => {
    const forbidden = await request(app).delete(`${base()}/${commentFromAdmin._id}`).set(authA);
    expect(forbidden.status).toBe(403);
    const byAdmin = await request(app).delete(`${base()}/${commentFromA._id}`).set(adminAuth);
    expect(byAdmin.status).toBe(204);
  });
});

describe('file uploads and downloads', () => {
  let fileA;
  const base = () => `/api/projects/${projectA._id}/files`;

  test('a client can upload an allowed file, stored under a random name', async () => {
    const res = await request(app)
      .post(base())
      .set(authA)
      .attach('file', PDF, { filename: 'report.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(201);
    fileA = res.body.file;
    expect(fileA.name).toBe('report.pdf');
    expect(fileA.size).toBe(PDF.length);
    expect(fileA.path).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(fs.existsSync(path.join(UPLOAD_DIR, fileA.path))).toBe(true);
  });

  test('a disallowed file type is rejected', async () => {
    const before = filesOnDisk();
    const res = await request(app)
      .post(base())
      .set(authA)
      .attach('file', Buffer.from('MZ fake program'), { filename: 'virus.exe', contentType: 'application/x-msdownload' });
    expect(res.status).toBe(415);
    expect(filesOnDisk()).toBe(before);
  });

  test('a file that lies about its type is rejected and removed from disk', async () => {
    const before = filesOnDisk();
    const res = await request(app)
      .post(base())
      .set(authA)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(res.status).toBe(415);
    expect(filesOnDisk()).toBe(before);
  });

  test('a file over the size limit is rejected', async () => {
    const big = Buffer.alloc(6 * 1024 * 1024);
    big.write('%PDF-');
    const res = await request(app)
      .post(base())
      .set(authA)
      .attach('file', big, { filename: 'big.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(413);
  });

  test("client B cannot upload into client A's project", async () => {
    const before = filesOnDisk();
    const res = await request(app)
      .post(base())
      .set(authB)
      .attach('file', PDF, { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(404);
    expect(filesOnDisk()).toBe(before);
  });

  test('downloads require login', async () => {
    const res = await request(app).get(`${base()}/${fileA._id}/download`);
    expect(res.status).toBe(401);
  });

  test('the owner can download, as an attachment', async () => {
    const res = await request(app).get(`${base()}/${fileA._id}/download`).set(authA);
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain('report.pdf');
    expect(Number(res.headers['content-length'])).toBe(PDF.length);
  });

  test("client B cannot download client A's file", async () => {
    const res = await request(app).get(`${base()}/${fileA._id}/download`).set(authB);
    expect(res.status).toBe(404);
  });

  test('admin can download any file', async () => {
    const res = await request(app).get(`${base()}/${fileA._id}/download`).set(adminAuth);
    expect(res.status).toBe(200);
  });

  test("a client cannot delete another user's file, but can delete their own", async () => {
    const adminUpload = await request(app)
      .post(base())
      .set(adminAuth)
      .attach('file', PDF, { filename: 'admin.pdf', contentType: 'application/pdf' });
    expect(adminUpload.status).toBe(201);

    const forbidden = await request(app).delete(`${base()}/${adminUpload.body.file._id}`).set(authA);
    expect(forbidden.status).toBe(403);

    const own = await request(app).delete(`${base()}/${fileA._id}`).set(authA);
    expect(own.status).toBe(204);
    expect(fs.existsSync(path.join(UPLOAD_DIR, fileA.path))).toBe(false);
  });
});