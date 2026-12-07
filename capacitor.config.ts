// Author::ImaadUllahKhanYameen
import type { CapacitorConfig } from '@capacitor/cli';

// The app id becomes permanent at the first store upload.
const config: CapacitorConfig = {
  appId: 'com.yameen.watchnext',
  appName: 'WatchNext',
  webDir: 'dist',
  backgroundColor: '#0f1117',
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
};

export default config;
