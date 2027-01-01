import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";

const sampleRate = 16_000;
const maxSeconds = 60;
const noSpeechNotice = "No speech detected. Try recording again.";

type Phase = "idle" | "starting" | "recording" | "transcribing";
type Recording = { controller: AbortController; stop?: () => void };
type RecordedAudio = { chunks: Float32Array[]; length: number; inputRate: number };

// Resamples WebView audio at its native rate and encodes it for the Tauri command.
async function encodeAudio({ chunks, length, inputRate }: RecordedAudio) {
  const outputLength = Math.min(sampleRate * maxSeconds, Math.ceil(length * sampleRate / inputRate));
  const offline = new OfflineAudioContext(1, outputLength, sampleRate);
  const input = offline.createBuffer(1, length, inputRate);
  const channel = input.getChannelData(0);
  let offset = 0;
  for (const chunk of chunks) {
    channel.set(chunk, offset);
    offset += chunk.length;
  }
  const source = offline.createBufferSource();
  source.buffer = input;
  source.connect(offline.destination);
  source.start();
  const output = (await offline.startRendering()).getChannelData(0);
  const bytes = new Uint8Array(output.length * Float32Array.BYTES_PER_ELEMENT);
  const pcm = new DataView(bytes.buffer);
  for (let index = 0; index < output.length; index++) {
    pcm.setFloat32(index * Float32Array.BYTES_PER_ELEMENT, Math.max(-1, Math.min(1, output[index])), true);
  }
  return bytes;
}

// Captures mono microphone audio until the user stops, the input ends, or the time limit is reached.
async function recordMicrophone(recording: Recording, onRecording: () => void): Promise<RecordedAudio> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone access is unavailable in this window.");
  }

  const { signal } = recording.controller;
  const context = new AudioContext();
  let stream: MediaStream | undefined;
  let timer: number | undefined;
  let capture: AudioWorkletNode | undefined;

  // Releases the audio resources on stop or unmount, even if mic permission resolves late.
  function release() {
    window.clearTimeout(timer);
    capture?.port.close();
    stream?.getTracks().forEach((track) => track.stop());
    if (context.state !== "closed") void context.close().catch(() => {});
    capture = undefined;
    stream = undefined;
  }

  signal.addEventListener("abort", release, { once: true });
  try {
    // Start resuming while the microphone button's user gesture is still active.
    const resumed = context.resume();
    void resumed.catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    signal.throwIfAborted();
    await resumed;
    signal.throwIfAborted();
    await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}dictation-worklet.js`);
    signal.throwIfAborted();

    const inputRate = context.sampleRate;
    const source = context.createMediaStreamSource(stream);
    capture = new AudioWorkletNode(context, "dictation", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    const chunks: Float32Array[] = [];
    let length = 0;
    capture.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      chunks.push(data);
      length += data.length;
      if (length >= inputRate * maxSeconds) recording.stop?.();
    };
    source.connect(capture).connect(context.destination);

    const [track] = stream.getAudioTracks();
    onRecording();
    await new Promise<void>((resolve) => {
      recording.stop = resolve;
      timer = window.setTimeout(resolve, maxSeconds * 1000);
      signal.addEventListener("abort", () => resolve(), { once: true });
      track?.addEventListener("ended", () => resolve(), { once: true });
    });
    signal.throwIfAborted();
    return { chunks, length, inputRate };
  } finally {
    recording.stop = undefined;
    signal.removeEventListener("abort", release);
    release();
  }
}

// Sends completed audio to TinyASR while discarding results after cancellation.
async function transcribeRecording(audio: RecordedAudio, signal: AbortSignal) {
  if (audio.length === 0) return "";

  const pcm = await encodeAudio(audio);
  signal.throwIfAborted();
  const transcript = await invoke<string>("transcribe_dictation", pcm);
  signal.throwIfAborted();
  return transcript.trim();
}

// Gives users a recovery action when the WebView denies microphone permission.
function describeDictationError(error: unknown) {
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "Microphone permission was denied. Allow access in System Settings and try again.";
  }
  return error instanceof Error ? error.message : String(error);
}

// Owns a single recording, releasing the microphone on stop, failure, or unmount.
export function useDictation(onTranscript: (text: string) => void) {
  const active = useRef<Recording | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [notice, setNotice] = useState("");

  useEffect(() => () => {
    active.current?.controller.abort();
    active.current = null;
  }, []);

  // Drives the composer status through capture and transcription for one recording.
  async function startDictation() {
    const recording: Recording = { controller: new AbortController() };
    active.current = recording;
    const { signal } = recording.controller;
    setNotice("");
    setPhase("starting");

    try {
      const audio = await recordMicrophone(recording, () => setPhase("recording"));
      signal.throwIfAborted();
      setPhase("transcribing");
      const transcript = await transcribeRecording(audio, signal);
      signal.throwIfAborted();
      if (transcript) onTranscript(transcript);
      else setNotice(noSpeechNotice);
    } catch (error) {
      if (!signal.aborted) setNotice(describeDictationError(error));
    } finally {
      if (active.current === recording) {
        active.current = null;
        setPhase("idle");
      }
    }
  }

  function toggle() {
    if (active.current) active.current.stop?.();
    else void startDictation();
  }

  return { phase, notice, toggle };
}
