import { isTauri } from "@tauri-apps/api/core";
import { ArrowUp, Mic, Sparkles, Square } from "lucide-react";
import type { KeyboardEvent } from "react";

import { Conversation } from "@/components/Conversation";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { useAgentChat } from "@/lib/agent-chat";
import { useDictation } from "@/lib/dictation";

import "./App.css";

// Keeps the microphone action and visual state together as recording starts and stops.
function DictationButton({ phase, toggle }: Pick<ReturnType<typeof useDictation>, "phase" | "toggle">) {
  const recording = phase === "recording";
  return (
    <Button
      type="button"
      size="icon-lg"
      variant={recording ? "destructive" : "outline"}
      disabled={phase === "starting" || phase === "transcribing"}
      aria-label={recording ? "Stop dictation" : "Start dictation"}
      onClick={toggle}
    >
      {recording ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
    </Button>
  );
}

// Submits on Enter while preserving newlines and input-method composition.
function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}

function ComposerNotice({ nativeApp, error }: { nativeApp: boolean; error: string }) {
  const notice = nativeApp ? error : "Open the desktop app to send messages.";
  return (
    <p id="connection-note" role="status" className="mt-3 text-center text-xs leading-5 text-muted-foreground empty:hidden">
      {notice}
    </p>
  );
}

// Combines typed and dictated text in the same draft and submits it to the local agent.
function MessageComposer({ chat }: { chat: ReturnType<typeof useAgentChat> }) {
  const dictation = useDictation((text) => {
    chat.setDraft((current) => current && !/\s$/.test(current) ? current + " " + text : current + text);
  });
  const nativeApp = isTauri();
  const canSend = nativeApp && chat.pending === null && Boolean(chat.draft.trim());
  const dictationStatus = {
    idle: dictation.notice,
    starting: "Opening microphone…",
    recording: "Recording…",
    transcribing: "Transcribing…",
  }[dictation.phase];

  return (
    <footer className="shrink-0 px-4 pb-5 pt-3 sm:px-8 sm:pb-6">
      <div className="mx-auto max-w-2xl">
        <form
          aria-label="Message composer"
          className="rounded-2xl border bg-card p-3 shadow-xs"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSend) void chat.send();
          }}
        >
          <label htmlFor="message" className="sr-only">Message your agent</label>
          <Textarea
            id="message"
            name="message"
            value={chat.draft}
            onChange={(event) => chat.setDraft(event.target.value)}
            onKeyDown={handleComposerKey}
            placeholder="Message your agent…"
            aria-describedby="connection-note"
            className="max-h-48 min-h-24 resize-none border-0 bg-transparent px-2 py-2 shadow-none focus-visible:border-transparent focus-visible:ring-2 dark:bg-transparent"
          />
          <div className="mt-2 flex items-center justify-between gap-3 pl-2">
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Kbd>Shift</Kbd><span>+</span><Kbd>Enter</Kbd>
              <span className="ml-1">for a new line</span>
            </p>
            <div className="flex items-center gap-2">
              {nativeApp && <DictationButton phase={dictation.phase} toggle={dictation.toggle} />}
              <Button type="submit" size="icon-lg" disabled={!canSend} aria-label="Send message">
                <ArrowUp aria-hidden="true" />
              </Button>
            </div>
          </div>
          {nativeApp && (
            <p role="status" className="mt-2 px-2 text-xs text-muted-foreground empty:hidden">
              {dictationStatus}
            </p>
          )}
        </form>
        <ComposerNotice nativeApp={nativeApp} error={chat.error} />
      </div>
    </footer>
  );
}

// Hosts the conversation and the composer that sends messages to the agent.
function App() {
  const chat = useAgentChat();
  return (
    <main className="flex h-dvh min-h-80 flex-col bg-background text-foreground">
      <header className="flex shrink-0 items-center gap-3 border-b px-5 py-4 sm:px-8">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Sparkles className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">Personal Agent</h1>
          <p className="text-xs text-muted-foreground">Your everyday assistant</p>
        </div>
      </header>
      <Conversation turns={chat.turns} pending={chat.pending} />
      <MessageComposer chat={chat} />
    </main>
  );
}

export default App;
