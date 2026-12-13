const {defineConfig,devices} = require('@playwright/test');
module.exports = defineConfig({
  testDir:'./tests',
  testMatch:'**/*.spec.cjs',
  fullyParallel:true,
  workers:2,
  timeout:30000,
  use:{baseURL:'http://127.0.0.1:8931',trace:'retain-on-failure'},
  webServer:{command:'npm run start',url:'http://127.0.0.1:8931',reuseExistingServer:!process.env.CI},
  projects:[
    {name:'iphone-webkit',use:{...devices['iPhone 13'],defaultBrowserType:'webkit'}},
    {name:'chromium',use:{...devices['Pixel 7'],defaultBrowserType:'chromium',channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL}}
  ]
});
