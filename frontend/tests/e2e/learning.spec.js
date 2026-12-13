import { test, expect } from '@playwright/test';
import { postProgress } from './progress-helpers.js';

test.beforeEach(async ({ page }) => {
  const users = await (await page.request.get('/api/users')).json();
  const admin = users.find(user => user.name === (process.env.PW_ADMIN_NAME || 'root'));
  const login = await page.request.post('/api/users/auth', {
    data: { userId: admin.id, password: process.env.PW_ADMIN_PASSWORD || 'TestAdminPass!' }
  });
  expect(login.ok()).toBe(true);
  const catalog = await (await page.request.get('/api/courses')).json();
  const course = catalog.items.find(item => item.videoCount >= 2);
  await postProgress(page.request, '/api/user-progress/' + admin.id, {
    data: { courseId: course.id, data: { completed: {}, favorite: true, progress: { [course.videoIds[0]]: 45 } } }
  });
});

test('filtered views use compact summaries and preserve the library on return', async ({ page }) => {
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.goto('/courses?view=favorites&sort=newest');
  const course = page.getByRole('link', { name: /^Open course / }).first();
  await expect(course).toContainText('Resume');
  await expect(page.getByRole('button', { name: 'Favorites' })).toHaveAttribute('aria-pressed', 'true');
  expect(requests.filter(path => path === '/api/users/theme')).toHaveLength(1);
  expect(requests.filter(path => path.startsWith('/api/user-progress'))).toHaveLength(0);
  await page.getByRole('searchbox').fill('zzzz-unmatched-course');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(course).toBeVisible();
  await page.getByRole('button', { name: /^Read more about/ }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await course.click();
  await page.getByRole('button', { name: 'Back to courses' }).click();
  await expect(page.getByRole('button', { name: 'Favorites' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('course-sort')).toHaveValue('newest');
});

test('switches videos and layout without replacing the player, and protects resets', async ({ page }) => {
  await page.goto('/courses?view=inProgress');
  await page.getByRole('link', { name: /^Open course / }).first().click();
  const current = page.locator('[aria-current="true"][data-testid^="lesson-video-"]');
  await expect(current).toContainText('45% watched');
  const first = await current.getAttribute('data-testid');
  await page.getByRole('button', { name: 'Next video' }).click();
  await expect(current).not.toHaveAttribute('data-testid', first);
  await page.getByRole('button', { name: 'Previous video' }).click();
  await expect(current).toHaveAttribute('data-testid', first);
  const player = await page.locator('video').elementHandle();
  await page.getByRole('button', { name: 'Wide player' }).click();
  expect(await player.evaluate(node => node === document.querySelector('video'))).toBe(true);
  await page.getByRole('button', { name: 'Reset course progress' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(current).toContainText('45% watched');
  await page.getByRole('button', { name: 'Mark course as completed' }).click();
  await expect(page.getByTestId('course-completion-toast')).toBeVisible();
  await expect.poll(async () => (await (await page.request.get('/api/courses?view=completed')).json()).totalItems).toBeGreaterThan(0);
});

test('course files fit a narrow screen and keyboard focus returns after closing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/courses');
  await page.getByRole('link', { name: /^Open course / }).first().click();
  const name = 'worksheet'.repeat(12) + '.pdf';
  await page.route('**/list-files', route => route.fulfill({ json: {
    success: true, filesByFolder: [{ folderName: 'Practice', relativePathForDisplay: 'Practice',
      files: [{ name, formattedSize: '4 KB', downloadPath: 'Practice/' + name }] }]
  } }));
  const files = page.getByRole('button', { name: 'View Course Files' });
  await files.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('link', { name: 'Download ' + name })).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(files).toBeFocused();
});

test('a failed scan leaves the library usable and the health check returns no profiles', async ({ page }) => {
  const health = await page.request.get('/api/status/health');
  expect(await health.json()).toEqual({ ok: true });
  await page.route('**/api/status/scan', route => route.fulfill({ json: {
    complete: false, inProgress: false, error: 'Missing mount'
  } }));
  await page.goto('/courses');
  await expect(page.getByRole('alert')).toContainText('The scan failed');
  await expect(page.getByRole('link', { name: /^Open course / }).first()).toBeVisible();
});
