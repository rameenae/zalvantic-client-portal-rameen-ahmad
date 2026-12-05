require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const Client = require('./models/Client');
const User = require('./models/User');
const Project = require('./models/Project');
const Milestone = require('./models/Milestone');

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);

  await User.deleteMany({});
  await Client.deleteMany({});
  await Milestone.deleteMany({});

  const [acme, globex] = await Client.create([
    { name: 'Ali Khan', company: 'Acme Traders' },
    { name: 'Sara Ahmed', company: 'Globex Logistics' },
  ]);

  const passwordHash = await bcrypt.hash('Password123!', 10);

  await User.create([
    { email: 'admin@zalvantic.test', passwordHash, role: 'admin' },
    { email: 'ali@acme.test', passwordHash, role: 'client', clientId: acme._id },
    { email: 'sara@globex.test', passwordHash, role: 'client', clientId: globex._id },
  ]);
      const [web, mobile, dash, brand] = await Project.create([
        { clientId: acme._id, name: 'Website Redesign', description: 'New company website with a blog and contact forms.', status: 'active', startDate: new Date('2026-10-01') },
        { clientId: acme._id, name: 'Mobile App MVP', description: 'First version of the customer ordering app.', status: 'planning', startDate: new Date('2026-12-01') },
        { clientId: globex._id, name: 'Logistics Dashboard', description: 'Live dashboard for shipments and delivery times.', status: 'active', startDate: new Date('2026-09-15') },
        { clientId: globex._id, name: 'Brand Refresh', description: 'New logo, colours and brand guide.', status: 'completed', startDate: new Date('2026-06-01') },
      ]);

    await Milestone.create([
    { projectId: web._id, title: 'Discovery and sitemap', dueDate: new Date('2026-10-20'), status: 'approved', order: 0 },
    { projectId: web._id, title: 'Design mockups', dueDate: new Date('2026-11-10'), status: 'approved', order: 1 },
    { projectId: web._id, title: 'Frontend build', dueDate: new Date('2026-12-20'), status: 'in_progress', order: 2 },
    { projectId: web._id, title: 'Content and launch', dueDate: new Date('2027-01-15'), status: 'planned', order: 3 },
    { projectId: mobile._id, title: 'Requirements', dueDate: new Date('2026-12-20'), status: 'planned', order: 0 },
    { projectId: mobile._id, title: 'Clickable prototype', dueDate: new Date('2027-01-30'), status: 'planned', order: 1 },
    { projectId: dash._id, title: 'Data model', dueDate: new Date('2026-10-05'), status: 'approved', order: 0 },
    { projectId: dash._id, title: 'API integration', dueDate: new Date('2026-12-10'), status: 'awaiting_approval', order: 1 },
    { projectId: dash._id, title: 'Dashboard UI', dueDate: new Date('2027-01-10'), status: 'in_progress', order: 2 },
    { projectId: brand._id, title: 'Logo', dueDate: new Date('2026-06-20'), status: 'approved', order: 0 },
    { projectId: brand._id, title: 'Brand guide', dueDate: new Date('2026-07-15'), status: 'approved', order: 1 },
    { projectId: brand._id, title: 'Handover', dueDate: new Date('2026-08-01'), status: 'approved', order: 2 },
  ]);
  console.log('Seed complete');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});