/** There is no usable session, or Keycloak refused to renew it: the user must sign in again */
export class SignInRequiredError extends Error {
  constructor(message = 'Sign-in required') {
    super(message);
    this.name = 'SignInRequiredError';
  }
}

/**
 * The session could not be checked or renewed right now (Keycloak, PostgreSQL
 * or the network is not answering). The session is kept: trying again later
 * may well work.
 */
export class AuthUnavailableError extends Error {
  constructor(message = 'Authentication is temporarily unavailable', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AuthUnavailableError';
  }
}

/** An authenticated caller does not have access to manager features. */
export class ManagerAccessDeniedError extends Error {
  constructor() {
    super('Manager access denied');
    this.name = 'ManagerAccessDeniedError';
  }
}
