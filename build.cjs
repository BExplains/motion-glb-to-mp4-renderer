const { build } = require('esbuild');
const fs = require('node:fs');
fs.mkdirSync('build', { recursive: true });
fs.cpSync('node_modules/three/examples/jsm/libs/draco/gltf', 'build/draco', { recursive: true });
fs.cpSync('node_modules/three/examples/jsm/libs/basis', 'build/basis', { recursive: true });
build({ entryPoints: ['src/app.jsx'], bundle: true, format: 'esm', outfile: 'build/app.js', loader: { '.jsx': 'jsx' }, minify: true, sourcemap: false }).catch(() => process.exit(1));
