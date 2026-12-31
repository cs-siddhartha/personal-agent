# Personal Agent desktop

A Tauri 2 chat client for the local Python agent, built with React, TypeScript,
and Vite.

## Prerequisites

- Node.js 22.12+ (or a newer supported LTS release) and npm.
- Rust and Cargo, installed using [rustup](https://rustup.rs/).
- The [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.
  On macOS, install the Xcode Command Line Tools with `xcode-select --install`.

## Development

From the repository root, run `uv sync --locked` and set `OPENAI_API_KEY` in the
project's `.env` file. Then run the desktop app from this directory:

```sh
npm ci
npm run tauri dev
```

Type or dictate a message, then press Enter or click Send. The app starts its
Python worker on the first message and keeps conversation context until the
worker exits. For a build that should use a different checkout, launch it with
`PERSONAL_AGENT_ROOT` set to that checkout's absolute path.

For a browser-only UI preview, run `npm run dev` and open the local URL printed
by Vite. Sending messages requires the native desktop app.

## Build

```sh
npm run build       # Type-check and build the frontend
npm run tauri build # Build the native app and installer
```

`src/` contains the UI. `src-tauri/` contains the Rust entry point, window
configuration, and desktop permissions. The desktop worker uses the project's
Python environment and runs independently of the terminal and Telegram sessions.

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

## Spoken replies

Download and extract the [Kokoro 1.0 model pack](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2).
Place the extracted `kokoro-multi-lang-v1_0` folder inside the same `models/`
directory used for dictation. The first desktop build downloads the Sherpa ONNX
runtime. After setup, Kokoro generates speech locally using the English
`af_heart` voice.

Click **Listen** below an agent reply to play it. Click **Stop** to interrupt
playback. Selecting another reply stops the previous one.
