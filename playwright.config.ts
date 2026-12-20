import {defineConfig,devices} from '@playwright/test'
const port=Number(process.env.E2E_PORT||4174)
// Locally the browser may live outside Playwright's cache; CI uses the normally installed one.
const executablePath=process.env.PW_CHROMIUM_PATH
const launchOptions=executablePath?{executablePath}:{}
export default defineConfig({
  testDir:'test/e2e',
  fullyParallel:true,
  forbidOnly:!!process.env.CI,
  retries:process.env.CI?1:0,
  reporter:process.env.CI?[['list'],['html',{open:'never'}]]:'list',
  webServer:{command:'node serve.mjs',url:`http://127.0.0.1:${port}`,env:{PORT:String(port)},reuseExistingServer:!process.env.CI},
  use:{baseURL:`http://127.0.0.1:${port}`,trace:'off'},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome'],browserName:'chromium',viewport:{width:1440,height:900},launchOptions}},
    {name:'phone',use:{...devices['iPhone 13'],browserName:'chromium',defaultBrowserType:'chromium',viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,launchOptions}}
  ]
})
