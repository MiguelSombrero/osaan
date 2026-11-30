// Test setup runs in Node: it handles process-level unhandled rejections below.
/// <reference types="node" />
import '@testing-library/jest-dom/vitest';
import { setupMswServer } from './test/mocks/server';

// Setup MSW server lifecycle (beforeAll, afterEach, afterAll)
setupMswServer();

// Fail any test in which MUI warns: its deprecation and misuse warnings all start
// with "MUI:" and go to console.error or console.warn. They still print as usual.
const muiWarnings: string[] = [];
const originalConsole = { error: console.error, warn: console.warn };
for (const level of ['error', 'warn'] as const) {
  console[level] = (...args: unknown[]) => {
    const message = args.map(String).join(' ');
    if (message.includes('MUI:')) muiWarnings.push(message);
    originalConsole[level](...args);
  };
}
afterEach(() => {
  const warnings = muiWarnings.splice(0);
  if (warnings.length > 0) {
    throw new Error(`MUI warned during this test:\n${warnings.join('\n')}`);
  }
});

// Mock window.location for login/logout tests
// Store original location to restore parts of it
const originalLocation = window.location;

const locationMock = {
  ...originalLocation,
  assign: vi.fn(),
  replace: vi.fn(),
  reload: vi.fn(),
  href: 'http://localhost:3000/',
  origin: 'http://localhost:3000',
  protocol: 'http:',
  host: 'localhost:3000',
  hostname: 'localhost',
  port: '3000',
  pathname: '/',
  search: '',
  hash: '',
};

Object.defineProperty(window, 'location', {
  value: locationMock,
  writable: true,
  configurable: true,
});

// Reset location mock before each test
beforeEach(() => {
  locationMock.assign.mockClear();
  locationMock.replace.mockClear();
  locationMock.href = 'http://localhost:3000/';
  locationMock.pathname = '/';
  locationMock.search = '';
});

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

// Clear localStorage before each test
beforeEach(() => {
  localStorage.clear();
});

// Suppress unhandled rejection warnings for expected errors in tests
// This prevents test output pollution when intentionally testing error scenarios
const originalUnhandledRejection = process.listeners('unhandledRejection');
process.removeAllListeners('unhandledRejection');
process.on('unhandledRejection', (reason: unknown) => {
  // Ignore ApiError rejections from React Query mutations in tests
  // These are intentional and handled by the components
  const error = reason as { name?: string; constructor?: { name?: string } } | undefined;
  if (error?.name === 'ApiError' || error?.constructor?.name === 'ApiError') {
    return;
  }
  // Re-throw other unhandled rejections
  originalUnhandledRejection.forEach(listener => {
    if (typeof listener === 'function') {
      listener(reason, Promise.reject(reason));
    }
  });
});
