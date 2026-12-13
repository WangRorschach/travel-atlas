const { chromium } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
(async () => {
  const root = path.resolve(__dirname, '..', 'icons');
  const svg = await fs.readFile(path.join(root, 'icon.svg'), 'utf8');
  const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL});
  try {
    const page = await browser.newPage({deviceScaleFactor:1});
    for (const [name, size] of [['icon-192',192],['icon-512',512],['apple-touch-icon',180]]) {
      await page.setViewportSize({width:size,height:size});
      await page.setContent(`<style>html,body{margin:0}svg{width:100vw;height:100vh;display:block}</style>${svg}`);
      await page.screenshot({path:path.join(root, name + '.png')});
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
