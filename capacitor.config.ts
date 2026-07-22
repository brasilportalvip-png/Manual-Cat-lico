import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.manualcatolico.app',
  appName: 'Manual Católico',
  webDir: 'dist',

  server: {
    url: 'https://manual-cat-lico.vercel.app',
    cleartext: false
  }
};

export default config;