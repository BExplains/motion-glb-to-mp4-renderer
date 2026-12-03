# Third-party components

The application source is MIT licensed; see LICENSE. Bundled third-party programs retain their own licences. The portable distribution includes their licence files and Chromium's LICENSES.chromium.html. The application's MIT licence does not replace these licences.

- Electron: MIT, plus Chromium and other bundled component notices in the application folder. https://github.com/electron/electron
- Three.js: MIT. https://github.com/mrdoob/three.js
- React and React DOM: MIT. https://github.com/facebook/react
- ffmpeg-static: GPL-3.0-or-later. https://github.com/eugeneware/ffmpeg-static
- The Windows FFmpeg executable supplied by ffmpeg-static b6.1.1 is Gyan's FFmpeg 6.1.1 essentials build, GPL v3. Its upstream licence, build configuration, and source information are included in `resources/app/node_modules/ffmpeg-static/ffmpeg.exe.LICENSE` and `ffmpeg.exe.README`.

FFmpeg upstream source for that build: https://github.com/FFmpeg/FFmpeg/tree/e38092ef93

FFmpeg build provider and source/build information: https://www.gyan.dev/ffmpeg/builds/

FFmpeg binary distribution used by this project: https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1

Additional dependency notices are retained under `resources/app/node_modules/` in the portable distribution. Users supply their own GLB models and are responsible for those models' licences.
