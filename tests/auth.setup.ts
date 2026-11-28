import { test as setup, expect } from '@playwright/test';

// Log in through the API
setup('authenticate', async ({ request }) => {
  const response = await request.post('/api/login', {
    data: { username: process.env.TEST_USER!, password: process.env.TEST_PASS! },
  });
  expect(response.ok(), 'Login should succeed').toBeTruthy();

  await request.storageState({ path: '.auth/user.json' });
});
