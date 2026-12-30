# Personal Agent desktop

A minimal Tauri 2 shell with React, TypeScript, and Vite. It currently shows a
welcome screen; it does not start or connect to the Python agent.

## Prerequisites

- Node.js 22.12+ (or a newer supported LTS release) and npm.
- Rust and Cargo, installed using [rustup](https://rustup.rs/).
- The [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.
  On macOS, install the Xcode Command Line Tools with `xcode-select --install`.

## Development

From this directory:

```sh
npm ci
npm run tauri dev
```

For a browser-only preview (no Rust required), run `npm run dev` and open the
local URL printed by Vite.

## Build

```sh
npm run build       # Type-check and build the frontend
npm run tauri build # Build the native app and installer
```

`src/` contains the UI. `src-tauri/` contains the Rust entry point, window
configuration, and desktop permissions. The Python backend remains in the parent
directory and runs separately using its existing commands.

## Desktop dictation

Download `en-ru-uk.tzf.gz` and `silero_vad.onnx.gz` from the
[TinyASR model files](https://huggingface.co/TelegramMessenger/TinyASR/tree/main/models)
and decompress them into `models/` in the app's data directory. On macOS, the
full directory is `~/Library/Application Support/com.personalagent.desktop/models/`.
The app expects the filenames `en-ru-uk.tzf` and `silero_vad.onnx`.

Launch the native desktop app and click the microphone next to Send. Allow mic
access when prompted, speak in English, then click Stop. After 60 seconds,
recording stops automatically. TinyASR runs locally and adds the transcript to
your editable draft.
