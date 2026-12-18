/* Creates an admin user, a few sample flags (including the QuickBite demo flag) and a dev API key. */
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const env = require('../config/env');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Flag = require('../models/Flag');
const ApiKey = require('../models/ApiKey');
const { hashKey } = require('../middleware/apiKeyAuth');

async function run() {
  await connectDB();

  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  let admin = await User.findOne({ email });
  if (!admin) {
    admin = await User.create({ name: 'Admin', email, passwordHash: await bcrypt.hash(password, 10), role: 'admin' });
    console.log(`Created admin ${email} / ${password}`);
  }

  const samples = [
    {
      key: 'one-tap-reorder',
      name: 'One-tap reorder',
      description: 'Reorder button on the order history page of the QuickBite demo.',
      environments: {
        dev: { enabled: true, rolloutPercentage: 100, rules: [] },
        staging: { enabled: true, rolloutPercentage: 100, rules: [] },
        prod: { enabled: true, rolloutPercentage: 20, rules: [{ attribute: 'email', operator: 'ends_with', value: '@quickbite.com' }] },
      },
    },
    {
      key: 'new-checkout',
      name: 'New checkout flow',
      description: 'Single-page checkout. Only on in dev while it is being built.',
      environments: {
        dev: { enabled: true, rolloutPercentage: 100, rules: [] },
        staging: { enabled: false, rolloutPercentage: 0, rules: [] },
        prod: { enabled: false, rolloutPercentage: 0, rules: [] },
      },
    },
    {
      key: 'dark-mode',
      name: 'Dark mode',
      description: 'Theme toggle in settings. Rolled out to half of production users.',
      environments: {
        dev: { enabled: true, rolloutPercentage: 100, rules: [] },
        staging: { enabled: true, rolloutPercentage: 100, rules: [] },
        prod: { enabled: true, rolloutPercentage: 50, rules: [] },
      },
    },
  ];

  for (const s of samples) {
    const exists = await Flag.findOne({ key: s.key });
    if (!exists) {
      await Flag.create({ ...s, createdBy: admin.email });
      console.log(`Created flag ${s.key}`);
    }
  }

  if ((await ApiKey.countDocuments()) === 0) {
    const raw = `ffh_dev_${crypto.randomBytes(24).toString('hex')}`;
    await ApiKey.create({
      name: 'Seed dev key', environment: 'dev', prefix: raw.slice(0, 12), keyHash: hashKey(raw), createdBy: admin.email,
    });
    console.log(`Created dev API key (shown once): ${raw}`);
  }

  process.exit(0);
}

run().catch((err) => { console.error(err); process.exit(1); });
