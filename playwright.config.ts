import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests',fullyParallel:false,workers:1,timeout:60000,expect:{timeout:10000},
  reporter:[['list'],['html',{outputFolder:'qa/playwright-report',open:'never'}]],
  outputDir:'qa/test-results',
  use:{baseURL:process.env.APP_URL||'http://127.0.0.1:5173',viewport:{width:1440,height:900},headless:true,
    launchOptions: process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {},
    screenshot:'only-on-failure',trace:'retain-on-failure'}
});
