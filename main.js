const { app, BrowserWindow, Menu } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

let mainWindow = null;
let server = null;

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const htmlPath = path.join(__dirname, 'index.html');
    const s = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      if (cleanUrl === '/' || cleanUrl === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(htmlPath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const addr = s.address();
      resolve({ server: s, port: addr.port });
    });
  });
}

async function createWindow() {
  Menu.setApplicationMenu(null);
  const started = await startLocalServer();
  server = started.server;

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    backgroundColor: '#05080f',
    autoHideMenuBar: true,
    title: '奇幻小镇',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL(`http://127.0.0.1:${started.port}/index.html`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow).catch((err) => {
  console.error('Failed to start AfterRain:', err);
  app.quit();
});

app.on('window-all-closed', () => {
  if (server) {
    try { server.close(); } catch (_) {}
    server = null;
  }
  app.quit();
});
