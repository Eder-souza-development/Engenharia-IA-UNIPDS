import { test, expect } from '@playwright/test';

const APP_PATH = '/vanilla-js-web-app-example/';
const INITIAL_TITLES = ['AI Alien', 'Predator Night Vision', 'ET Bilu'];

test.describe('Home page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_PATH, { waitUntil: 'domcontentloaded' });
  });

  test('loads the app at the expected path', async ({ page }) => {
    await expect(page).toHaveURL(/\/vanilla-js-web-app-example\/$/);
    await expect(page).toHaveTitle('TDD Frontend Example');
  });

  test('shows the form fields and submit button', async ({ page }) => {
    await expect(page.getByRole('textbox', { name: 'Image Title' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Image URL' })).toHaveAttribute(
      'placeholder',
      'https://img.com/erick.png',
    );
    await expect(page.getByRole('button', { name: 'Submit Form' })).toBeVisible();
  });

  test('lists the initial images', async ({ page }) => {
    const list = page.getByRole('main');
    await expect(list.getByRole('article')).toHaveCount(INITIAL_TITLES.length);
    for (const title of INITIAL_TITLES) {
      await expect(list.getByRole('heading', { name: title, level: 4 })).toBeVisible();
      await expect(list.getByRole('img', { name: title })).toBeVisible();
    }
  });
});
