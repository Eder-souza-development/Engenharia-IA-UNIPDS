import { test, expect, type Page } from '@playwright/test';

const APP_PATH = '/vanilla-js-web-app-example/';
const INITIAL_COUNT = 3;
const TITLE_ERROR = 'Please type a title for the image.';
const URL_ERROR = 'Please type a valid URL';
// An image served by the app itself: fast and with no third-party dependency.
const IMAGE_URL = 'https://erickwendel.github.io/vanilla-js-web-app-example/img/et-bilu.jpeg';

function formElements(page: Page) {
  return {
    title: page.getByRole('textbox', { name: 'Image Title' }),
    imageUrl: page.getByRole('textbox', { name: 'Image URL' }),
    submit: page.getByRole('button', { name: 'Submit Form' }),
    cards: page.getByRole('main').getByRole('article'),
  };
}

// Unique per test run so tests never depend on (or collide with) existing data.
const uniqueTitle = (label: string) => `${label} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

test.beforeEach(async ({ page }) => {
  await page.goto(APP_PATH, { waitUntil: 'domcontentloaded' });
  await expect(formElements(page).cards).toHaveCount(INITIAL_COUNT);
});

test.describe('Form submission', () => {
  test('adds a new card to the end of the list', async ({ page }) => {
    const { title, imageUrl, submit, cards } = formElements(page);
    const newTitle = uniqueTitle('Playwright Cat');
    const newUrl = IMAGE_URL;

    await title.fill(newTitle);
    await imageUrl.fill(newUrl);
    await submit.click();

    await expect(cards).toHaveCount(INITIAL_COUNT + 1);
    const newCard = cards.last();
    await expect(newCard.getByRole('heading', { name: newTitle, level: 4 })).toBeVisible();
    await expect(newCard.getByRole('img', { name: newTitle })).toHaveAttribute('src', newUrl);
  });

  test('clears the form and focuses the title after submitting', async ({ page }) => {
    const { title, imageUrl, submit } = formElements(page);

    await title.fill(uniqueTitle('Reset Check'));
    await imageUrl.fill(IMAGE_URL);
    await submit.click();

    await expect(title).toHaveValue('');
    await expect(imageUrl).toHaveValue('');
    await expect(title).toBeFocused();
    await expect(page.getByText(TITLE_ERROR)).toBeHidden();
    await expect(page.getByText(URL_ERROR)).toBeHidden();
  });

  test('keeps the new card after reloading the page', async ({ page }) => {
    const { title, imageUrl, submit, cards } = formElements(page);
    const newTitle = uniqueTitle('Persisted');

    await title.fill(newTitle);
    await imageUrl.fill(IMAGE_URL);
    await submit.click();
    // The app saves to localStorage ~200ms after submit and only then renders the card,
    // so wait for the card before reloading or the save is lost.
    await expect(cards).toHaveCount(INITIAL_COUNT + 1);
    await page.reload({ waitUntil: 'domcontentloaded' });

    await expect(cards).toHaveCount(INITIAL_COUNT + 1);
    await expect(page.getByRole('heading', { name: newTitle, level: 4 })).toBeVisible();
  });
});

test.describe('Form validation', () => {
  test('shows both errors when submitting an empty form', async ({ page }) => {
    const { title, submit, cards } = formElements(page);

    await submit.click();

    await expect(page.getByText(TITLE_ERROR)).toBeVisible();
    await expect(page.getByText(URL_ERROR)).toBeVisible();
    await expect(title).toBeFocused();
    await expect(cards).toHaveCount(INITIAL_COUNT);
  });

  test('requires an image URL', async ({ page }) => {
    const { title, imageUrl, submit, cards } = formElements(page);

    await title.fill(uniqueTitle('Only Title'));
    await submit.click();

    await expect(page.getByText(URL_ERROR)).toBeVisible();
    await expect(page.getByText(TITLE_ERROR)).toBeHidden();
    await expect(imageUrl).toBeFocused();
    await expect(cards).toHaveCount(INITIAL_COUNT);
  });

  test('requires a title', async ({ page }) => {
    const { title, imageUrl, submit, cards } = formElements(page);

    await imageUrl.fill(IMAGE_URL);
    await submit.click();

    await expect(page.getByText(TITLE_ERROR)).toBeVisible();
    await expect(page.getByText(URL_ERROR)).toBeHidden();
    await expect(title).toBeFocused();
    await expect(cards).toHaveCount(INITIAL_COUNT);
  });

  test('rejects an invalid URL', async ({ page }) => {
    const { title, imageUrl, submit, cards } = formElements(page);

    await title.fill(uniqueTitle('Bad URL'));
    await imageUrl.fill('not-a-url');
    await submit.click();

    await expect(page.getByText(URL_ERROR)).toBeVisible();
    await expect(page.getByText(TITLE_ERROR)).toBeHidden();
    await expect(imageUrl).toBeFocused();
    await expect(cards).toHaveCount(INITIAL_COUNT);
  });
});
