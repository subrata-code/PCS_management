import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { loadConfig } from './config/env.js';
import { MongooseAuthStore } from './services/mongooseAuthStore.js';
import { MongooseOperationsStore } from './services/mongooseOperationsStore.js';
import { MongooseOrgStore } from './services/mongooseOrgStore.js';
import { MongoosePayrollStore } from './services/mongoosePayrollStore.js';
import { MongoosePolicyStore } from './services/policyStore.js';
import { MongooseWorkforceStore } from './services/mongooseWorkforceStore.js';

async function main(): Promise<void> {
  const config = loadConfig();

  if (config.mongodbUri) {
    try {
      await connectDatabase(config.mongodbUri);
      console.log(JSON.stringify({ level: 'info', msg: 'MongoDB connected' }));
    } catch (err) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          msg: 'MongoDB unavailable at startup; continuing in degraded mode',
          error: String(err),
        }),
      );
    }
  } else {
    console.warn(
      JSON.stringify({
        level: 'warn',
        msg: 'MONGODB_URI not set in .env; running without database connection',
      }),
    );
  }

  const app = createApp(config, {
    store: new MongooseAuthStore(),
    orgStore: new MongooseOrgStore(),
    workforceStore: new MongooseWorkforceStore(),
    payrollStore: new MongoosePayrollStore(),
    operationsStore: new MongooseOperationsStore(),
    policyStore: new MongoosePolicyStore(),
  });
  const server = app.listen(config.port, () => {
    console.log(
      JSON.stringify({
        level: 'info',
        msg: `${config.appName} API listening on http://localhost:${config.port}`,
        env: config.nodeEnv,
      }),
    );
  });

  const shutdown = async (signal: string) => {
    console.log(JSON.stringify({ level: 'info', msg: `Received ${signal}, shutting down` }));
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
