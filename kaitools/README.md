# KaiTools
Run `node kaitools/build.cjs` from the repository root, then serve `kaitools/dist`
as the root of a static HTTP server. The build runs the original logic smoke
checks and writes a page for every tool. No npm dependencies are required.

The existing Render service builds this folder from the `kaitools-web` branch.
File input uses local browser object URLs. There are no uploads or media
processing services. Render's other linked branches and services are independent.

Media support:
- Images decode and export via browser APIs. Animated inputs are flattened;
  JPEG output composites white. Orientation/resize/crop output is PNG.
- Video input codec support depends on the browser. MediaRecorder exports
  clips in real time, up to 90 seconds per export and 1280 pixels on the long
  side when encoding video. It is not a frame-accurate editor.
- The client installs no codecs and never forces an extension that does not
  match the selected recorder MIME type. Some browsers only support WebM.
