import { test, expect } from '@fixtures/base.fixture';
import { HomePage } from '@pages/HomePage';
import { LoginPage } from '@pages/LoginPage';
import { ProductsPage } from '@pages/ProductsPage';

const AD_HOSTS = [
  'googlesyndication.com',
  'doubleclick.net',
  'googleadservices.com',
  'adservice.google.com',
  'fundingchoicesmessages.google.com',
];

test.describe('Visual Regression @visual', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (AD_HOSTS.some((host) => url.includes(host))) {
        return route.abort();
      }
      return route.continue();
    });
    await page.addStyleTag({
      content:
        'ins.adsbygoogle, iframe[id^="aswift"], .google-auto-placed { display: none !important; }',
    }).catch(() => {});
  });

  test('homepage visual snapshot @visual', async ({ page }) => {
    const home = new HomePage(page);
    await home.goto();
    await page.addStyleTag({
      content:
        'ins.adsbygoogle, iframe[id^="aswift"], .google-auto-placed { display: none !important; }',
    });
    await expect(page).toHaveScreenshot('homepage.png', { fullPage: true, maxDiffPixels: 100 });
  });

  test('login page visual snapshot @visual', async ({ page }) => {
    const login = new LoginPage(page);
    await login.goto();
    await page.addStyleTag({
      content:
        'ins.adsbygoogle, iframe[id^="aswift"], .google-auto-placed { display: none !important; }',
    });
    await expect(page).toHaveScreenshot('login.png', { fullPage: true, maxDiffPixels: 100 });
  });

  test('products page visual snapshot @visual', async ({ page }) => {
    const products = new ProductsPage(page);
    await products.goto();
    await page.addStyleTag({
      content:
        'ins.adsbygoogle, iframe[id^="aswift"], .google-auto-placed { display: none !important; }',
    });
    await expect(page).toHaveScreenshot('products.png', { fullPage: true, maxDiffPixels: 200 });
  });

  test('cart page visual snapshot @visual', async ({ page, productsPage, header }) => {
    await productsPage.goto();
    await productsPage.addToCartByIndex(0);
    await header.goToCart();
    await page.addStyleTag({
      content:
        'ins.adsbygoogle, iframe[id^="aswift"], .google-auto-placed { display: none !important; }',
    });
    await expect(page).toHaveScreenshot('cart.png', { fullPage: true, maxDiffPixels: 150 });
  });
});