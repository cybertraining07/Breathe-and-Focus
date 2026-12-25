
const { app, BrowserWindow, session, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
require('dotenv').config();
process.env.SMARTSPECTRA_DIAGNOSTICS = '1';

const apiKey = process.env.SMARTSPECTRA_API_KEY?.trim();
const diagnosticsPath = path.join(__dirname, 'diagnostics.log');

function writeDiagnostic(message) {
  try {
    fs.appendFileSync(
      diagnosticsPath,
      `[${new Date().toISOString()}] ${message}\n`,
      'utf8'
    );
  } catch (error) {
    console.error('Could not write diagnostic:', error.message);
  }
}

if (!apiKey || apiKey === 'your_api_key_here') {
  app.whenReady().then(async () => {
    await dialog.showMessageBox({
      type: 'error',
      title: 'SmartSpectra API key required',
      message: 'Add your SmartSpectra API key to the .env file before starting Breathe & Focus.'
    });
    app.quit();
  });
} else {
  const { bindSmartSpectraIpc } = require('@smartspectra/node-sdk/main');

  function createWindow() {
    session.defaultSession.setPermissionRequestHandler(
      (webContents, permission, callback, details) => {
        const requestingUrl =
          (details && details.requestingUrl) ||
          (webContents && webContents.getURL()) ||
          '';

        callback(permission === 'media' && requestingUrl.startsWith('file://'));
      }
    );

    const win = new BrowserWindow({
      width: 1180,
      height: 820,
      minWidth: 900,
      minHeight: 680,
      backgroundColor: '#101820',
      title: 'Breathe & Focus',
      webPreferences: {
      preload: require.resolve('@smartspectra/node-sdk/preload'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
    });

    bindSmartSpectraIpc(win, { logger: (level, msg) => writeDiagnostic('[SDK MAIN ' + level + '] ' + msg) });

    writeDiagnostic('Main process diagnostic listener installed');

    win.webContents.on('console-message', (...args) => {
      const details = args[1];

      let message;
      try {
        message = JSON.stringify(args, (_key, value) =>
          typeof value === 'bigint' ? value.toString() : value
        );
      } catch {
        message = String(details);
      }

      writeDiagnostic(`console-message event: ${message}`);
    });

    win.webContents.on('did-finish-load', () => {
      writeDiagnostic('Renderer finished loading');

      const config = JSON.stringify({ apiKey });
      win.webContents.executeJavaScript(
        `window.__BREATHE_CONFIG__ = ${config};
         window.dispatchEvent(new Event('breathe-config-ready'));`
      );
    });

    win.loadFile(path.join(__dirname, 'index.html'));
  }

  app.whenReady().then(createWindow);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
