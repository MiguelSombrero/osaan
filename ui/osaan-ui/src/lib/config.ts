const bool = (value: string | undefined, fallback = false): boolean => {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true';
};

const number = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** A comma-separated list, as an array without the blanks */
const list = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const nodeEnv = process.env.NODE_ENV || 'development';

export const config = {
  env: nodeEnv,
  isDev: nodeEnv === 'development',
  isProd: nodeEnv === 'production',

  // URLs
  appUrl: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',

  // Microservice URLs (server-side only)
  skillCatalogApiUrl:
    process.env.SKILL_CATALOG_API_URL || 'http://localhost:8092',
  employeeApiUrl: process.env.EMPLOYEE_API_URL || 'http://localhost:8091',
  competenceProfileApiUrl:
    process.env.COMPETENCE_PROFILE_API_URL || 'http://localhost:8093',
  competenceMatchingApiUrl:
    process.env.COMPETENCE_MATCHING_API_URL || 'http://localhost:8094',

  // How long a service gets to answer a server-side call, connecting included, before the call
  // counts as unavailable. Without one undici waits five minutes.
  serviceRequestTimeoutMs: number(process.env.SERVICE_REQUEST_TIMEOUT_MS, 5_000),

  // Better Auth. The secret signs the session cookie and encrypts the provider
  // tokens stored in PostgreSQL.
  auth: {
    url: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
    secret: process.env.BETTER_AUTH_SECRET || '',
    // Addresses and ranges of the proxies in front of the app (the mesh's pods).
    // The client's address is the last one in X-Forwarded-For that is not theirs;
    // with none listed only a header holding one address is believed.
    trustedProxies: list(process.env.AUTH_TRUSTED_PROXIES),
  },

  // Keycloak
  keycloak: {
    enabled: bool(process.env.KEYCLOAK_ENABLED, false),
    // The realm's URL as the server calls it: the issuer, unless the back channel
    // is another address, as in k3d, which names Keycloak's in-cluster Service.
    // Browsers' URLs come from the discovery document read there.
    backchannelUrl: process.env.KEYCLOAK_BACKCHANNEL_URL || process.env.KEYCLOAK_ISSUER || '',
    clientId: process.env.KEYCLOAK_CLIENT_ID || '',
    clientSecret: process.env.KEYCLOAK_CLIENT_SECRET || '',
  },

  // PostgreSQL, for the accounts and provider tokens. The variable names are
  // the ones the microservices read, so k3d supplies them from the same
  // operator-generated secret. The defaults are the Compose database.
  postgres: {
    host: process.env.POSTGRESQL_HOST || 'localhost',
    port: number(process.env.POSTGRES_PORT, 5432),
    database: process.env.POSTGRES_DB || 'postgres',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || '',
    // k3d's PostgreSQL accepts TLS connections only; Compose's has none
    ssl: bool(process.env.POSTGRES_SSL, false),
    // The schema Better Auth owns, apart from the services' tables
    schema: 'auth',
  },

  // Redis
  redis: {
    enabled: bool(process.env.REDIS_ENABLED, false),
    host: process.env.REDIS_HOST || 'localhost',
    port: number(process.env.REDIS_PORT, 6379),
    // The Valkey ACL user; without one the client signs in as `default`
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
  },
} as const;

export const isKeycloakEnabled = config.keycloak.enabled;
export const isRedisEnabled = config.redis.enabled;
