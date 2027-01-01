import { invoke } from "@tauri-apps/api/core";
import { useRef, useState } from "react";

export type ChatTurn = { text: string; reply: string };

// Owns the draft and chat history while the local agent answers one turn at a time.
export function useAgentChat() {
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const sending = useRef(false);

  // Retains the draft on failure and keeps any edits made while the agent was answering.
  async function send() {
    const text = draft.trim();
    if (!text || sending.current) return;

    sending.current = true;
    setPending(text);
    setError("");
    try {
      const reply = await invoke<string>("send_agent_message", { text });
      setTurns((current) => [...current, { text, reply: reply.trim() || "The agent returned an empty reply." }]);
      setDraft((current) => current === draft ? "" : current);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      sending.current = false;
      setPending(null);
    }
  }

  return { draft, setDraft, turns, pending, error, send };
}
