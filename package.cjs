const path = require('node:path');
(async () => {
  const { packager } = await import('@electron/packager');
  const root = path.resolve(__dirname), out = path.resolve(root, 'dist');
  if (out !== path.join(root, 'dist')) throw new Error('Invalid package destination.');
  const results = await packager({ dir: root, name: 'GLB-Reference-Renderer', platform: 'win32', arch: 'x64',
    out, overwrite: true, asar: false,
    ignore: [/^\/dist(?:\/|$)/, /^\/tests(?:\/|$)/, /^\/src(?:\/|$)/, /^\/test-output(?:\/|$)/]
  });
  console.log('Packaged:', results.join('\n'));
})().catch(error => { console.error(error); process.exitCode = 1; });
