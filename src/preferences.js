export const formats = { 'Landscape · 1080p': [1920, 1080], 'Portrait · 1080p': [1080, 1920], 'Square · 1080': [1080, 1080], 'Landscape · 720p': [1280, 720], 'Portrait · 720p': [720, 1280] };
export const preferenceKey = 'glb-reference-renderer.preferences.v1';
export function readPreferences() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(preferenceKey)) || {}; } catch { saved = {}; }
  return {
    format: Object.hasOwn(formats, saved.format) ? saved.format : 'Landscape · 1080p',
    fps: [24, 30, 60].includes(saved.fps) ? saved.fps : 30,
    background: /^#[0-9a-f]{6}$/i.test(saved.background) ? saved.background : '#deded8',
    grid: saved.grid === true,
    stillDuration: Number.isFinite(saved.stillDuration) && saved.stillDuration > 0 && saved.stillDuration <= 3600 ? saved.stillDuration : 3
  };
}
