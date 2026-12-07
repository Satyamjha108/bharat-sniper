import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bharatsniper.ops',
  appName: 'GARUDA MAX',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0b0f17',
    allowMixedContent: false,
  },
};

export default config;
