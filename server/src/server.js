const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');

async function main() {
  await connectDB();
  console.log('MongoDB connected');
  const server = app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));

  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
