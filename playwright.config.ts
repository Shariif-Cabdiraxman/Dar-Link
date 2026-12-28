import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'./e2e',
  use:{baseURL:'http://127.0.0.1:5188',browserName:'chromium',channel:process.env.PLAYWRIGHT_CHANNEL},
  webServer:{
    command:'npm run dev -- --host 127.0.0.1 --port 5188 --strictPort',
    url:'http://127.0.0.1:5188',
    env:{DAR_API_PORT:'3008',DATABASE_PATH:'.data/e2e.sqlite'},
    reuseExistingServer:false,
    timeout:30000
  }
})
