function outputName({ name, animationName, width, height }) {
  const glbName = String(name || 'model.glb').split(/[\\/]/).pop().replace(/\.glb$/i, '');
  const preferred = typeof animationName === 'string' && animationName.trim() ? animationName.trim() : glbName;
  const base = preferred.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, 160) || 'model';
  const orientation = width === height ? 'Square' : width > height ? 'Landscape' : 'Portrait';
  return `${base}-${orientation}-${Math.min(width, height)}p.mp4`;
}
module.exports = { outputName };
