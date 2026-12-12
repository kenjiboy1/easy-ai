const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('easyDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: '1.0.0',
});
