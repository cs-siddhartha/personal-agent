import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";

type Playback = { context?: AudioContext };
type SpeechStatus = {
  replyIndex: number;
  phase: "preparing" | "playing" | "error";
  message: string;
};

// Plays one reply at a time and releases Web Audio resources when playback stops.
export function useReplySpeech() {
  const current = useRef<Playback | null>(null);
  const [status, setStatus] = useState<SpeechStatus | null>(null);

  useEffect(() => () => {
    void current.current?.context?.close().catch(() => {});
    current.current = null;
  }, []);

  function stop() {
    const playback = current.current;
    current.current = null;
    void playback?.context?.close().catch(() => {});
    setStatus(null);
  }

  // Opens Web Audio from the Listen gesture and drops audio from a superseded request.
  async function playReply(playback: Playback, replyIndex: number, text: string) {
    const context = new AudioContext();
    playback.context = context;
    await context.resume();
    if (current.current !== playback) return;

    const wav = await invoke<ArrayBuffer>("synthesize_reply", { text });
    if (current.current !== playback) return;

    const buffer = await context.decodeAudioData(wav);
    if (current.current !== playback) return;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => {
      if (current.current === playback) stop();
    };
    source.start();
    setStatus({ replyIndex, phase: "playing", message: "" });
  }

  // Starts a fresh playback request and reports a synthesis or device error on that reply.
  async function listen(replyIndex: number, text: string) {
    stop();
    const playback: Playback = {};
    current.current = playback;
    setStatus({ replyIndex, phase: "preparing", message: "Preparing audio…" });
    try {
      await playReply(playback, replyIndex, text);
    } catch (error) {
      if (current.current !== playback) return;
      stop();
      const message = error instanceof Error ? error.message : String(error);
      setStatus({ replyIndex, phase: "error", message });
    }
  }

  return { status, listen, stop };
}
