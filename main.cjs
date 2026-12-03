const { app, BrowserWindow, ipcMain, dialog, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const ffmpeg = require('ffmpeg-static');
const { outputName } = require('./output-name.cjs');
if (process.argv.includes('--test-hidden') && process.env.GLB_TEST_USER_DATA) app.setPath('userData', process.env.GLB_TEST_USER_DATA);
let window, job;

async function cancel() {
  const current = job;
  if (!current) return;
  job = null;
  current.child.kill();
  await current.done;
  await fs.rm(current.temp, { force: true });
}

ipcMain.handle('export:start', async (_event, config) => {
  if (job) throw new Error('An export is already running.');
  const { width, height, fps, duration } = config;
  if (![width, height].every(v => Number.isInteger(v) && v >= 64 && v <= 3840 && v % 2 === 0)
      || ![24, 30, 60].includes(fps) || !Number.isFinite(duration) || duration <= 0 || duration > 3600) {
    throw new Error('Invalid export settings. Duration must be between 0 and 3600 seconds.');
  }
  const name = outputName(config);
  const result = await dialog.showSaveDialog(window, {
    title: 'Export reference video', defaultPath: path.join(app.getPath('videos'), name),
    filters: [{ name: 'MP4 video', extensions: ['mp4'] }]
  });
  if (result.canceled || !result.filePath) return null;
  const output = /\.mp4$/i.test(result.filePath) ? result.filePath : result.filePath + '.mp4';
  const temp = path.join(path.dirname(output), `.glb-render-${randomUUID()}.mp4`);
  const frames = Math.max(1, Math.ceil(duration * fps - 1e-7));
  // A rational rate preserves the exact clip duration even between nominal frame boundaries.
  const micros = Math.max(1, Math.round(duration * 1000000));
  const child = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-vcodec', 'png', '-framerate', `${frames * 1000000}/${micros}`,
    '-i', 'pipe:0', '-an', '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'fast',
    '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-video_track_timescale', '1000000', temp],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  const current = { child, temp, output, frames, received: 0, error: '', writing: false };
  child.stderr.on('data', data => { current.error = (current.error + data.toString()).slice(-8000); });
  child.stdin.on('error', error => { current.error ||= error.message; });
  current.done = new Promise(resolve => {
    child.on('error', error => { current.error = error.message; resolve(-1); });
    child.on('close', code => resolve(code));
  });
  job = current;
  return { frames, duration: micros / 1000000 };
});

ipcMain.handle('export:frame', async (_event, bytes) => {
  const current = job;
  if (!current || current.writing || current.received >= current.frames) throw new Error('No export ready for this frame.');
  if (!(bytes instanceof Uint8Array) || bytes.length > 96 * 1024 * 1024
      || Buffer.from(bytes.subarray(0, 8)).toString('hex') !== '89504e470d0a1a0a') throw new Error('Invalid PNG frame.');
  current.writing = true;
  try {
    await new Promise((resolve, reject) => current.child.stdin.write(bytes, error => error ? reject(error) : resolve()));
    current.received++;
  } finally { current.writing = false; }
});

ipcMain.handle('export:finish', async () => {
  const current = job;
  if (!current || current.received !== current.frames) throw new Error('Export did not receive all frames.');
  current.child.stdin.end();
  const code = await current.done;
  if (job !== current) throw new Error('Export cancelled.');
  job = null;
  if (code !== 0) {
    await fs.rm(current.temp, { force: true });
    throw new Error(current.error || `Encoder exited with code ${code}.`);
  }
  try { await fs.rename(current.temp, current.output); }
  catch (error) { await fs.rm(current.temp, { force: true }); throw error; }
  return current.output;
});
ipcMain.handle('export:cancel', cancel);

app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: /^https?:|^wss?:/i.test(details.url) });
  });
  session.defaultSession.setPermissionRequestHandler((_web, _permission, callback) => callback(false));
  window = new BrowserWindow({ width: 1380, height: 900, minWidth: 800, minHeight: 620,
    backgroundColor: '#171b1b', title: 'GLB Reference Renderer', autoHideMenuBar: true,
    show: !process.argv.includes('--test-hidden'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.loadFile('index.html');
  window.on('close', event => {
    if (!job) return;
    event.preventDefault();
    cancel().finally(() => { window.destroy(); app.quit(); });
  });
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', event => {
  if (!job) return;
  event.preventDefault();
  cancel().finally(() => app.quit());
});
