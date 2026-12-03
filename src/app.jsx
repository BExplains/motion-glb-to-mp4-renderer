import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ModelScene } from './scene';
import { outputName } from '../output-name.cjs';
import { formats, preferenceKey, readPreferences } from './preferences';
import './style.css';

function App() {
  const [preferences] = useState(readPreferences);
  const host = useRef(), engine = useRef(), picker = useRef(), cancelled = useRef(false), busyRef = useRef(false);
  const [name, setName] = useState(''), [clips, setClips] = useState([]), [clip, setClip] = useState(0);
  const [playing, setPlaying] = useState(false), [time, setTime] = useState(0), [duration, setDuration] = useState(preferences.stillDuration);
  const [stillDuration, setStillDuration] = useState(preferences.stillDuration);
  const [format, setFormat] = useState(preferences.format), [fps, setFps] = useState(preferences.fps);
  const [background, setBackground] = useState(preferences.background), [grid, setGrid] = useState(preferences.grid);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(false), [drag, setDrag] = useState(false);
  const [status, setStatus] = useState('Everything stays on this computer.'), [error, setError] = useState(''), [progress, setProgress] = useState(0);
  const [width, height] = formats[format];
  useEffect(() => {
    try {
      engine.current = new ModelScene(host.current, setTime);
      engine.current.scene.background.set(preferences.background);
      engine.current.grid.visible = preferences.grid;
    }
    catch (e) { setError(`3D renderer could not start: ${e.message}`); }
    return () => engine.current?.dispose();
  }, []);
  useEffect(() => { if (engine.current && !busy) engine.current.size(Math.round(width / 2), Math.round(height / 2)); }, [format, busy]);
  useEffect(() => {
    try { localStorage.setItem(preferenceKey, JSON.stringify({ format, fps, background, grid, stillDuration })); }
    catch { setError('Settings could not be saved on this computer.'); }
  }, [format, fps, background, grid, stillDuration]);
  async function load(file) {
    if (!file || busyRef.current || !engine.current) return;
    if (!/\.glb$/i.test(file.name)) { setError('Please choose a .glb file.'); return; }
    busyRef.current = true; setLoading(true); setError(''); setStatus('Loading model and embedded textures…');
    engine.current.playing = false; setPlaying(false);
    try {
      const animations = await engine.current.load(file);
      if (!animations.length) engine.current.duration = stillDuration;
      setName(file.name); setClips(animations); setClip(0); setTime(0); setDuration(engine.current.duration);
      setStatus(animations.length ? `${animations.length} animation${animations.length === 1 ? '' : 's'} found. Ready to export.` : 'No animation found. Export a still view with the duration below.');
    } catch (e) { setError(e.message); setStatus('Could not load this model.'); }
    finally { busyRef.current = false; setLoading(false); }
  }
  function selectClip(value) { setClip(value); engine.current.selectClip(value); setDuration(engine.current.duration); setTime(0); }
  function play() { const next = !playing; setPlaying(next); engine.current.playing = next; }
  async function exportMP4() {
    if (!name || busyRef.current) return;
    busyRef.current = true; cancelled.current = false; setBusy(true); setProgress(0); setError('');
    const scene = engine.current, oldTime = scene.time, wasPlaying = scene.playing;
    scene.playing = false; scene.exporting = true; scene.controls.enabled = false;
    try {
      setStatus('Choose where to save your MP4…');
      const output = await window.exportVideo.start({ name, animationName: clips[clip]?.originalName, width, height, fps, duration });
      if (!output) { setStatus('Export cancelled.'); return; }
      scene.size(width, height); scene.grid.visible = false;
      for (let frame = 0; frame < output.frames; frame++) {
        if (cancelled.current) throw new Error('Export cancelled.');
        scene.seek(frame * output.duration / output.frames);
        await window.exportVideo.frame(await scene.png());
        setProgress((frame + 1) / output.frames);
        setStatus(`Rendering frame ${frame + 1} of ${output.frames}…`);
      }
      if (cancelled.current) throw new Error('Export cancelled.');
      setStatus('Finishing MP4…');
      const saved = await window.exportVideo.finish();
      setStatus(`Saved: ${saved}`);
    } catch (e) {
      await window.exportVideo.cancel().catch(() => {});
      if (cancelled.current) setStatus('Export cancelled. No partial video saved.');
      else { setError(e.message); setStatus('Export failed. Your model and camera are preserved.'); }
    } finally {
      scene.grid.visible = grid; scene.size(Math.round(width / 2), Math.round(height / 2));
      scene.seek(oldTime); scene.exporting = false; scene.controls.enabled = true; scene.playing = wasPlaying;
      busyRef.current = false; setBusy(false);
    }
  }
  const disabled = busy || loading;
  return <main onDragOver={e => { e.preventDefault(); if (!disabled) setDrag(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false); }} onDrop={e => { e.preventDefault(); setDrag(false); load(e.dataTransfer.files[0]); }}>
    <header><div className="wordmark"><span className="mark">R</span><div><h1>GLB Reference Renderer</h1><p>Model to motion. Entirely offline.</p></div></div><span className="local">LOCAL WORKSPACE</span><button disabled={disabled} onClick={() => picker.current.click()}>Open GLB</button></header>
    <input ref={picker} id="model-file" type="file" accept=".glb" hidden onChange={e => { load(e.target.files[0]); e.target.value = ''; }} />
    <div className="workspace">
      <section className="stage-area" aria-label="Model viewport">
        <div className="stage-heading"><span>{name || 'Your reference starts here'}</span><span className="mono">{width} × {height}</span></div>
        <div className={`stage ${drag ? 'dragging' : ''}`}>
          <div className="canvas-wrap" style={{ aspectRatio: `${width} / ${height}`, maxWidth: `min(100%, calc((100vh - 265px) * ${width / height}))` }} ref={host} />
          {!name && <div className="empty"><span className="eyebrow">01 / LOAD A MODEL</span><h2>Give your model<br />a frame of reference.</h2><p>Drop a GLB here, or choose a file.<br />Textures and animations load with it.</p><button className="primary" disabled={disabled} onClick={() => picker.current.click()}>Choose GLB file</button></div>}
          {drag && <div className="drop-message">Drop to load your GLB</div>}
          {loading && <div className="drop-message">Loading model…</div>}
        </div>
        <div className="camera-bar"><span>Drag to orbit <b>·</b> Scroll to zoom <b>·</b> Right-drag to pan</span><button disabled={!name || disabled} onClick={() => engine.current.fit()}>Fit model</button></div>
        <div className="timeline"><button disabled={!name || disabled || !clips.length} onClick={play}>{playing ? 'Pause' : 'Play'}</button><input aria-label="Animation timeline" type="range" min="0" max={duration} step="0.001" value={time} disabled={!name || disabled || !clips.length} onChange={e => { engine.current.seek(+e.target.value); setTime(+e.target.value); }} /><span className="mono">{time.toFixed(2)} / {Number(duration).toFixed(2)}s</span></div>
      </section>
      <aside><fieldset disabled={disabled}><section className="settings-section"><span className="eyebrow">02 / COMPOSE</span><h2>Frame the motion</h2>
        <label>Animation<select aria-label="Animation" disabled={!clips.length} value={clip} onChange={e => selectClip(+e.target.value)}>{clips.length ? clips.map((c, i) => <option key={i} value={i}>{c.name} · {c.duration.toFixed(2)}s</option>) : <option>No animation · still view</option>}</select></label>
        <div className="camera-field"><span>Camera view</span><div className="segmented" role="group" aria-label="Camera view">{['front', 'side', 'top'].map(view => <button key={view} disabled={!name} onClick={() => engine.current.view(view)}>{view}</button>)}</div></div>
        <label className="color-row">Background<input aria-label="Background color" type="color" value={background} onChange={e => { setBackground(e.target.value); engine.current.scene.background.set(e.target.value); }} /></label>
        <label className="check"><input type="checkbox" checked={grid} onChange={e => { setGrid(e.target.checked); engine.current.grid.visible = e.target.checked; }} /> Ground grid <small>preview only</small></label>
      </section><section className="settings-section"><span className="eyebrow">03 / EXPORT</span><h2>Ready for reference</h2>
        <label>Video size<select value={format} onChange={e => setFormat(e.target.value)}>{Object.keys(formats).map(f => <option key={f}>{f}</option>)}</select></label>
        <div className="paired"><label>Frame rate<select value={fps} onChange={e => setFps(+e.target.value)}>{[24, 30, 60].map(f => <option key={f} value={f}>{f} fps</option>)}</select></label><label>Duration (seconds)<input aria-label="Duration (seconds)" type="number" min="0.01" max="3600" step="0.01" value={duration} readOnly={clips.length > 0} onChange={e => { const value = +e.target.value; setDuration(e.target.value === '' ? '' : value); engine.current.duration = value || 3; if (value > 0 && value <= 3600) setStillDuration(value); }} /></label></div>
        <p className="hint">{clips.length ? 'Duration follows the selected animation, from its first frame.' : 'Choose how long to hold this still view.'} The camera stays where you place it.</p>
        <div className="output"><span>OUTPUT FILE</span><strong>{outputName({ name, animationName: clips[clip]?.originalName, width, height })}</strong><small>MP4 · H.264 · no audio</small></div>
        <button className="primary export" disabled={!name || !Number.isFinite(duration) || duration <= 0 || duration > 3600} onClick={exportMP4}>Export MP4 <span>→</span></button>
      </section></fieldset>{busy && <div className="export-progress"><progress value={progress} max="1" /><button onClick={() => { cancelled.current = true; setStatus('Cancelling after current frame…'); }}>Cancel export</button></div>}</aside>
    </div><footer><span className={error ? 'error' : ''} role={error ? 'alert' : 'status'}>{error || status}</span><span className="footer-note">No uploads. No account. No connection.</span></footer>
  </main>;
}
createRoot(document.getElementById('root')).render(<App />);
