# KaiTools
Run `npm ci` and then `node kaitools/build.cjs` from the repository root, then serve `kaitools/dist`
as the root of a static HTTP server. The build runs the original logic smoke
checks and writes a page for every tool. It copies the pinned Harper and jsdiff
assets and their licenses from the dependency tree.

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

Writing and comparison:
- Harper runs in a dedicated worker, loaded only when checking text.
- Standard rewriting is rules-based; browser AI is offered only when supported.
- Text compare accepts up to 4,000 lines and 500,000 characters per side.
- No writing or comparison text is sent to a server.

Local AI: Rewrite Text optionally runs Qwen3-1.7B Q4_K_M in a wllama worker.
Only its weights (about 1.1 GB) are fetched from a pinned Hugging Face revision.
Text stays on the device. The weights may be kept in browser site storage.
A local GGUF file can be used instead. Browser and RAM limits apply.

Cloud AI is separate from local media tools. The FLUX and Wan demos use the
public Hugging Face Gradio APIs directly. They send data only after consent,
without any KaiTools API key or server proxy, and are subject to shared quotas.
