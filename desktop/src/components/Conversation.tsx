import { isTauri } from "@tauri-apps/api/core";
import { MessageSquare } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ChatTurn } from "@/lib/agent-chat";
import { useReplySpeech } from "@/lib/reply-speech";

// Displays a plain-text message so replies can preserve whitespace safely.
function ChatMessage({ author, text, children }: { author: "You" | "Agent"; text: string; children?: ReactNode }) {
  const alignment = author === "You" ? "ml-auto bg-muted" : "mr-auto bg-card";
  return (
    <article className={`max-w-[85%] rounded-2xl border px-4 py-3 ${alignment}`}>
      <h2 className="text-xs font-semibold text-muted-foreground">{author}</h2>
      <p className="mt-1 whitespace-pre-wrap wrap-break-word text-sm leading-6">{text}</p>
      {children}
    </article>
  );
}

// Offers playback on agent messages and associates preparation or errors with that reply.
function AgentReply({ index, text, speech }: { index: number; text: string; speech: ReturnType<typeof useReplySpeech> }) {
  const status = speech.status?.replyIndex === index ? speech.status : { phase: undefined, message: "" };
  return (
    <ChatMessage author="Agent" text={text}>
      {isTauri() && (
        <ReplyPlayback
          phase={status.phase}
          message={status.message}
          onListen={() => void speech.listen(index, text)}
          onStop={speech.stop}
        />
      )}
    </ChatMessage>
  );
}

function ReplyPlayback({ phase, message, onListen, onStop }: {
  phase?: "preparing" | "playing" | "error";
  message?: string;
  onListen: () => void;
  onStop: () => void;
}) {
  const active = phase === "preparing" || phase === "playing";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button type="button" variant="ghost" size="sm" onClick={active ? onStop : onListen}>
        {active ? "Stop" : "Listen"}
      </Button>
      <p role="status" className="wrap-break-word text-xs text-muted-foreground empty:hidden">{message}</p>
    </div>
  );
}

function Welcome() {
  return (
    <section className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-5 flex size-12 items-center justify-center rounded-xl border bg-muted/40">
        <MessageSquare className="size-5 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h2 className="text-2xl font-semibold tracking-tight">What can I help with?</h2>
    </section>
  );
}

// Keeps the newest message in view as turns and replies arrive.
export function Conversation({ turns, pending }: { turns: ChatTurn[]; pending: string | null }) {
  const end = useRef<HTMLDivElement>(null);
  const speech = useReplySpeech();
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [turns, pending]);

  if (turns.length === 0 && pending === null) {
    return <ScrollArea className="min-h-0 flex-1" aria-label="Conversation"><Welcome /></ScrollArea>;
  }

  return (
    <ScrollArea className="min-h-0 flex-1" aria-label="Conversation">
      <div role="log" aria-label="Messages" className="mx-auto grid max-w-2xl gap-4 px-6 py-6">
        {turns.map(({ text, reply }, index) => (
          <div key={index} className="grid gap-4">
            <ChatMessage author="You" text={text} />
            <AgentReply index={index} text={reply} speech={speech} />
          </div>
        ))}
        {pending !== null && (
          <>
            <ChatMessage author="You" text={pending} />
            <p role="status" className="px-1 text-sm text-muted-foreground">Waiting for the agent…</p>
          </>
        )}
        <div ref={end} />
      </div>
    </ScrollArea>
  );
}
