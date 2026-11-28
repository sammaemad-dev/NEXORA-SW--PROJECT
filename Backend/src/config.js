import 'dotenv/config';

const env = process.env;
const bool = (v, d) => (v === undefined ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));

export const config = {
  nodeEnv: env.NODE_ENV ?? 'development',
  port: Number(env.PORT ?? 4000),
  databaseUrl: env.DATABASE_URL ?? 'postgres://nexora:nexora@localhost:5432/nexora',
  jwtSecret: env.JWT_SECRET ?? 'dev-only-secret-change-me',
  jwtExpires: env.JWT_EXPIRES ?? '12h',
  corsOrigin: (env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
  simulatorEnabled: bool(env.SIMULATOR_ENABLED, true),
  simulatorIntervalS: Number(env.SIMULATOR_INTERVAL_S ?? 5),
  automationEnabled: bool(env.AUTOMATION_ENABLED, true),
  automationIntervalS: Number(env.AUTOMATION_INTERVAL_S ?? 30),
  telegram: { token: env.TELEGRAM_BOT_TOKEN ?? '', chatId: env.TELEGRAM_CHAT_ID ?? '' },
};

if (config.nodeEnv === 'production' && config.jwtSecret === 'dev-only-secret-change-me') {
  throw new Error('JWT_SECRET must be set in production');
}
