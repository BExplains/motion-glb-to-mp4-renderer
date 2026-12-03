# GLB Reference Renderer

An offline Windows desktop app for turning GLB animations into MP4 reference videos.

## Open the app

Download the Windows x64 ZIP from [GitHub Releases](https://github.com/BExplains/motion-glb-to-mp4-renderer/releases/latest), extract it, and double-click `GLB-Reference-Renderer.exe` inside the extracted folder. Windows 10/11 x64 with working WebGL/GPU drivers is the supported target. The executable is unsigned.

For a locally built copy, double-click `dist/GLB-Reference-Renderer-win32-x64/GLB-Reference-Renderer.exe`.
Keep the entire application folder together. No Node.js, internet connection, account, or separate FFmpeg installation is needed to run the packaged app.

1. Drop a `.glb` anywhere in the window, or click **Open GLB**.
2. Drag to orbit, scroll to zoom, right-drag to pan. **Fit model** resets framing; front/side/top provide standard views.
3. Choose an animation if the model contains multiple clips. Play or scrub to inspect the motion.
4. Choose the background, video size, and frame rate. The viewport has the same aspect ratio as the export. Grid lines are only a composition aid and are omitted from the video.
5. Click **Export MP4** and choose the destination. The suggested name uses the selected animation's name, falling back to the GLB filename when the animation is unnamed or absent. Orientation and resolution are appended, for example `Dance_Charleston-Portrait-1080p.mp4` or `model-Landscape-720p.mp4`. Characters Windows cannot use in filenames are replaced with underscores. The output label and save dialog use the same name.

Background color, ground-grid visibility, video size, frame rate, and the last valid still-video duration are saved locally and restored when you reopen the app. Animated models always use their own clip duration. Camera framing is set per model.

Exports start at the beginning of the selected animation and use its full length, regardless of the preview playhead. A 2-second animation produces a 2-second MP4. The current camera remains fixed throughout the video. For durations between frame boundaries, the effective frame rate is adjusted slightly around the selected rate to retain the clip length (microsecond precision). Models without animation use a configurable 3-second still duration by default.

Output uses H.264, yuv420p, and fast-start MP4 with no audio. Rendering is frame-by-frame, so slow machines do not create dropped frames or change playback speed. Cancelled and failed renders do not replace the destination file.

## Model compatibility

Uses Three.js GLTFLoader, including bundled Draco, Meshopt, and KTX2 decoders. GLB textures and buffers must be embedded; files referencing external assets are rejected with a message. Materials, skeletal animations, morph targets, and node animations supported by Three.js are supported. Custom glTF extensions or features outside its loader support may not reproduce the source application exactly. Model licences remain the responsibility of the person using them.

The app fits the model at the initial animation pose. For wide travelling motion, zoom out to leave room for the full movement. Changing the output aspect ratio changes the frame boundaries; adjust framing afterward. No MiniMax service is contacted: the MP4 is ready for you to use as a reference.

## Development

Requires Windows x64, Node.js 22.12 or newer, and npm. Development and packaging were tested with Node.js 26.12. Internet is needed to install dependencies and initially download Electron/FFmpeg; the resulting application runs offline.

Download and extract this repository's source ZIP, open PowerShell in that folder, then run:

```powershell
npm ci
npm start
```

`npm start` builds the frontend and launches the desktop app. To build without launching, run `npm run build`. To package a standalone Windows app:

```powershell
npm run package
```

The complete application is written to `dist/GLB-Reference-Renderer-win32-x64/`. To package and create a portable release ZIP plus SHA-256 checksum:

```powershell
npm run release:zip
```

Outputs: `dist/GLB-Reference-Renderer-v1.0.0-windows-x64.zip` and the matching `.zip.sha256` file. Keep the extracted folder intact; the executable needs its accompanying files. Packaging scripts target Windows x64; macOS and Linux distributions are not provided.

To verify a downloaded archive, compare `Get-FileHash .\GLB-Reference-Renderer-v1.0.0-windows-x64.zip -Algorithm SHA256` with the published `.sha256` file.

`npm test` runs the app hidden using its own renderer, generates animated/static GLB fixtures, exports MP4s, and checks codec, frame count, exact duration, changing animation frames, portrait output, overwrite, cancellation, offline restrictions, viewport proportions across formats and window sizes, output naming, and settings after a full restart. Tests use an isolated preferences folder. Tests require `ffprobe` on PATH; runtime does not.

Generated packages, dependencies, builds, and test output are excluded from Git. Bundled Electron and FFmpeg binaries exceed ordinary Git file limits and must remain outside Git. Keep dependency licence notices with redistributions; FFmpeg's accompanying licence is in `node_modules/ffmpeg-static`.

## Known issue

A one-frame mesh deformation was reported at the beginning of a `Dance_Charleston` export. The original video showed a first-frame outlier under software decoding, but the underlying cause has not yet been confirmed or fixed. Check the start of an export before using it as a reference. This release preserves the current renderer behavior; it does not claim to resolve that issue.

## Licence

Application source: [MIT](LICENSE). Bundled third-party components, including FFmpeg, have separate licences; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Implementation references: [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [Electron IPC](https://www.electronjs.org/docs/latest/tutorial/ipc), [Electron save dialogs](https://www.electronjs.org/docs/latest/api/dialog).
