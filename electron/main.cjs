const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const isDev = !app.isPackaged && Boolean(process.env.VITE_DEV_SERVER_URL || process.env.ELECTRON_DEV !== '0');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: '#111317',
    title: 'VRMA Studio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  if (isDev) {
    mainWindow.loadURL(devUrl).catch(() => {
      mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('dialog:open-animation', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Abrir archivo de animación',
    properties: ['openFile'],
    filters: [
      { name: 'Animaciones soportadas', extensions: ['fbx', 'bvh', 'glb', 'gltf', 'vmd', 'vrma'] },
      { name: 'FBX (Mixamo / Unity / Blender)', extensions: ['fbx'] },
      { name: 'BVH (Motion Capture)', extensions: ['bvh'] },
      { name: 'glTF / GLB / VRMA', extensions: ['glb', 'gltf', 'vrma'] },
      { name: 'VMD (MikuMikuDance)', extensions: ['vmd'] },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const buffer = await fs.readFile(filePath);
  return {
    name: path.basename(filePath),
    path: filePath,
    data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  };
});

ipcMain.handle('dialog:open-vrm', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Cargar avatar VRM para previsualización',
    properties: ['openFile'],
    filters: [
      { name: 'Avatar VRM', extensions: ['vrm', 'glb'] },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const buffer = await fs.readFile(filePath);
  return {
    name: path.basename(filePath),
    path: filePath,
    data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  };
});

ipcMain.handle('dialog:save-vrma', async (_event, payload) => {
  const { defaultName, data } = payload;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Guardar animación VRMA',
    defaultPath: defaultName || 'animation.vrma',
    filters: [
      { name: 'VRM Animation 1.0 (*.vrma)', extensions: ['vrma'] },
      { name: 'glTF Binary (*.glb)', extensions: ['glb'] },
    ],
  });
  if (result.canceled || !result.filePath) {
    return { saved: false };
  }
  const bytes = Buffer.from(data);
  await fs.writeFile(result.filePath, bytes);
  return {
    saved: true,
    filePath: result.filePath,
    bytes: bytes.byteLength,
  };
});
