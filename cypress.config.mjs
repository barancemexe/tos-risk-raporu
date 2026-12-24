import { defineConfig } from 'cypress';
import { resolve } from 'node:path';

export default defineConfig({
  video: true,
  videoCompression: false,
  viewportWidth: 1280,
  viewportHeight: 720,
  screenshotOnRunFailure: true,
  // Komut listesi gizlenir, sayfa videoda daha büyük görünür.
  env: { NO_COMMAND_LOG: 1 },
  e2e: {
    baseUrl: 'http://localhost:4600',
    supportFile: 'cypress/support/e2e.js',
    includeShadowDom: true,
    async setupNodeEvents(on) {
      await import('./demo/server.mjs');
      // Derlenmiş uzantının kendisi yüklenir; içerik betiği ve servis çalışanı taklit edilmez.
      on('before:browser:launch', (browser, launchOptions) => {
        // launchOptions.extensions Cypress 16'da Chrome'a iletilmiyor, bu yüzden bayrak doğrudan verilir.
        launchOptions.args.push(`--load-extension=${resolve('dist-e2e')}`, '--window-size=1360,860', '--force-device-scale-factor=1');
        return launchOptions;
      });
    },
  },
});
