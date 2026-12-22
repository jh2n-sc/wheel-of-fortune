import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.classroom.wheeloffortune',
  appName: 'Wheel of Fortune',
  webDir: 'dist',
  backgroundColor: '#020617',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#020617',
    allowMixedContent: true,
  },
};

export default config;
