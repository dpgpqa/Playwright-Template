import { test as base, APIRequestContext } from '@playwright/test';
import { startMockServer, stopMockServer } from './server.js';

/**
 * API test fixtures with shared Mock HTTP Server per worker
 * One server per worker, shared between both fixtures and stopped on worker teardown.
 */

function getWorkerPort(): number {
  const workerIndex = process.env.TEST_WORKER_INDEX ? parseInt(process.env.TEST_WORKER_INDEX, 10) : 0;
  return 3001 + (workerIndex || 0);
}

export const test = base.extend<object, {
  mockServerUrl: string;
  automationExerciseApiRequest: APIRequestContext;
  dummyJsonApiRequest: APIRequestContext;
}>({
  // Worker-scoped mock server: starts once per worker, stops only when worker tears down
  mockServerUrl: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const port = getWorkerPort();
      const url = await startMockServer(port);
      console.log(`[MockServer] Worker ${process.env.TEST_WORKER_INDEX || '0'} started on ${url}`);
      await use(url);
      await stopMockServer();
      console.log('[MockServer] Stopped for worker');
    },
    { scope: 'worker' },
  ],

  // Worker-scoped: runs once per worker process
  automationExerciseApiRequest: [
    async ({ mockServerUrl }, use) => {
      const { request } = await import('@playwright/test');
      const requestContext = await request.newContext({
        baseURL: `${mockServerUrl}/api`,
        extraHTTPHeaders: { 'Content-Type': 'application/json' },
      });

      await use(requestContext);
      await requestContext.dispose();
    },
    { scope: 'worker' },
  ],

  dummyJsonApiRequest: [
    async ({ mockServerUrl }, use) => {
      const { request } = await import('@playwright/test');
      const requestContext = await request.newContext({
        baseURL: mockServerUrl,
        extraHTTPHeaders: { 'Content-Type': 'application/json' },
      });

      await use(requestContext);
      await requestContext.dispose();
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
