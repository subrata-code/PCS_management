import { passwordSchema } from '@office-pulse/shared';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { loadConfig } from '../config/env.js';
import { hashPassword } from '../security/crypto.js';
import { MongooseAuthStore } from '../services/mongooseAuthStore.js';

async function seedAdmin(): Promise<void> {
  const config = loadConfig();

  if (!config.mongodbUri) {
    throw new Error('MONGODB_URI (or MONGO_URI) must be set in .env before running the seed script.');
  }
  if (!config.seedAdminEmail || !config.seedAdminPassword) {
    throw new Error(
      'SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD (or DEFAULT_ADMIN_EMAIL/DEFAULT_ADMIN_PASSWORD) must be set in .env.',
    );
  }
  if (config.seedAdminPassword.length < 10) {
    throw new Error('Seed Admin password must be at least 10 characters long.');
  }

  const pwdCheck = passwordSchema.safeParse(config.seedAdminPassword);
  if (!pwdCheck.success) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        msg: 'Seed Admin password does not meet full complexity policy — rotate it after first sign-in.',
        issues: pwdCheck.error.issues.map((i) => i.message),
      }),
    );
  }

  await connectDatabase(config.mongodbUri);
  const store = new MongooseAuthStore();
  const normalizedEmail = config.seedAdminEmail.trim().toLowerCase();

  try {
    const existing = await store.findUserByEmail(normalizedEmail);
    if (existing) {
      console.log(
        JSON.stringify({
          level: 'info',
          msg: 'Seed admin already exists; skipping creation',
          email: normalizedEmail,
          role: existing.role,
        }),
      );
      return;
    }

    const passwordHash = await hashPassword(config.seedAdminPassword);
    const admin = await store.createUser({
      name: config.seedAdminName,
      email: normalizedEmail,
      passwordHash,
      role: 'admin',
      status: 'active',
      department: 'Executive',
      emailVerified: true,
    });

    await store.createAuditLog({
      actorId: null,
      actorRole: 'system',
      action: 'admin.seeded',
      targetType: 'User',
      targetId: admin.id,
      metadata: { email: admin.email },
    });

    console.log(
      JSON.stringify({
        level: 'info',
        msg: 'First Admin account seeded successfully. Enable 2FA on first sign-in.',
        email: admin.email,
        id: admin.id,
      }),
    );
  } finally {
    await disconnectDatabase();
  }
}

seedAdmin().catch((err) => {
  console.error(String(err));
  process.exit(1);
});
