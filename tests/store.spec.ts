import { test, expect } from '@playwright/test';

const data = {
  shirt: { name: 'Bolt T-Shirt', price: 15.99 },
  mug: { name: 'Coffee Mug', price: 12.99 },
  bottle: { name: 'Water Bottle', price: 24.99 },
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test.describe('logged out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('login', async ({ page }) => {
    await page.getByTestId('username').fill(process.env.TEST_USER!);
    await page.getByTestId('password').fill(process.env.TEST_PASS!);
    await page.getByTestId('login-button').click();

    await expect(page, 'Should open products').toHaveURL(/inventory\.html/);
    await expect(page.getByTestId('user-name'), 'Should greet the user').toHaveText(
      `Hi, ${process.env.TEST_USER}`,
    );
  });
});

test.describe('logged in', () => {
  test('logout', { tag: '@a11y' }, async ({ page }) => {
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');

    await expect(page, 'Should be on the login page').toHaveURL('/');
    await expect(page.getByTestId('login-button'), 'Should be logged out').toBeVisible();
  });

  test('search', async ({ page }) => {
    const { shirt } = data;

    await page.getByTestId('search').fill(shirt.name);

    await expect(
      page.getByTestId('search-count'),
      'Should find only one result',
    ).toHaveText(`1 result for "${shirt.name}"`);
    await expect(
      page.getByTestId('inventory-item-name'),
      'Should show only that product',
    ).toHaveText([shirt.name]);
  });

  test('cart', async ({ page }) => {
    const { shirt, mug, bottle } = data;

    const products = page.getByTestId('inventory-item');
    for (const { name } of [shirt, mug, bottle]) {
      await products.filter({ hasText: name }).getByTestId('add').click();
    }
    await page.getByTestId('shopping-cart-link').click();
    const cartItems = page.getByTestId('cart-item');
    await cartItems.filter({ hasText: mug.name }).getByTestId('remove').click();

    const names = page.getByTestId('cart-item-name');
    await expect(names, 'Mug should be removed').toHaveText([shirt.name, bottle.name]);
    const [total] = await page.getByTestId('cart-total').allTextContents();
    expect(total, 'Total should match').toBe(`$${String(shirt.price + bottle.price)}`);
  });

  test('checkout', async ({ page }) => {
    const { bottle } = data;

    const products = page.getByTestId('inventory-item');
    await products.filter({ hasText: bottle.name }).getByTestId('add').click();
    await page.getByTestId('shopping-cart-link').click();
    await page.getByTestId('place-order').click();

    await expect(page, 'Should open confirmation').toHaveURL(/order-complete\.html/);
    await expect(page.getByTestId('title'), 'Order should be placed').toHaveText(
      'Thank you for your order!',
    );
  });

  test('orders', async ({ page }) => {
    await page.getByTestId('open-menu').click();
    await page.getByTestId('orders-sidebar-link').click();

    // Goal: the latest order summary at the top matches its row in the table.
    // 1. Read the latest order number and total from the summary.
    // 2. Find that order's row in the table and its TOTAL cell.
    // 3. Assert the table total equals the summary total.
  });
});
