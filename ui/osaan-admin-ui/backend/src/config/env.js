const bool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true';
};

const number = (value, fallback) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const nodeEnv = process.env.NODE_ENV || 'development';
const port = number(process.env.PORT, 3000);
const adminApiRateLimit = Number(process.env.ADMIN_API_RATE_LIMIT ?? 120);

if (!Number.isSafeInteger(adminApiRateLimit) || adminApiRateLimit < 1) {
  throw new Error('ADMIN_API_RATE_LIMIT must be a positive integer');
}

export const appConfig = {
  env: nodeEnv,
  port,
  adminApiRateLimit,
  baseUrl: process.env.BASE_URL || `http://localhost:${port}`,
  loginRedirectUrl: process.env.LOGIN_REDIRECT_URL || '/',
  logoutRedirectUrl: process.env.LOGOUT_REDIRECT_URL || process.env.LOGIN_REDIRECT_URL || '/',
  targetApi: process.env.TARGET_API || 'http://localhost:8092',
  redis: {
    enabled: bool(process.env.REDIS_ENABLED, false),
    host: process.env.REDIS_HOST || 'localhost',
    port: number(process.env.REDIS_PORT, 6379),
    // The Valkey ACL user; without one the client signs in as `default`
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
  },
  session: {
    secret: process.env.SESSION_SECRET,
    cookieSecure:
      process.env.SESSION_COOKIE_SECURE === 'true'
        ? true
        : process.env.SESSION_COOKIE_SECURE === 'false'
        ? false
        : nodeEnv === 'production',
  },
  keycloak: {
    enabled: bool(process.env.KEYCLOAK_ENABLED, false),
    issuerBaseUrl: process.env.KEYCLOAK_ISSUER_BASE_URL,
    // The realm's URL as the backend calls it, when that is not the issuer: k3d
    // names Keycloak's in-cluster Service, which browsers cannot reach
    backchannelUrl: process.env.KEYCLOAK_BACKCHANNEL_URL || undefined,
    clientId: process.env.KEYCLOAK_CLIENT_ID,
    clientSecret: process.env.KEYCLOAK_CLIENT_SECRET || undefined,
  },
};

if (appConfig.env === 'production' && !appConfig.session.secret?.trim()) {
  throw new Error('SESSION_SECRET is required in production');
}

export const isKeycloakEnabled = appConfig.keycloak.enabled;
