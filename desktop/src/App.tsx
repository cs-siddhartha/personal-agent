import { ArrowUp, MessageSquare, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import "./App.css";

// Provides the chat shell while the agent connection is added separately.
function App() {
  return (
    <TooltipProvider>
      <main className="flex h-dvh min-h-80 flex-col bg-background text-foreground">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Sparkles className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold">Personal Agent</h1>
              <p className="text-xs text-muted-foreground">Your everyday assistant</p>
            </div>
          </div>
          <Tooltip>
            <TooltipTrigger
              aria-label="Agent status: not connected"
              className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Badge variant="outline" className="gap-1.5 rounded-full px-2.5 py-1">
                <span className="size-1.5 rounded-full bg-muted-foreground" />
                Not connected
              </Badge>
            </TooltipTrigger>
            <TooltipContent>The agent connection is not set up yet.</TooltipContent>
          </Tooltip>
        </header>

        <ScrollArea className="min-h-0 flex-1" aria-label="Conversation">
          <section className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-5 flex size-12 items-center justify-center rounded-2xl border bg-muted/40">
              <MessageSquare className="size-5 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h2 className="text-2xl font-semibold tracking-tight">What can I help with?</h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
              Ask a question, work with your files, remember something,
              or set up a recurring task.
            </p>
          </section>
        </ScrollArea>

        <footer className="shrink-0 px-4 pb-5 pt-3 sm:px-8 sm:pb-6">
          <div className="mx-auto max-w-2xl">
            <form
              aria-label="Message composer"
              className="rounded-2xl border bg-card p-3 shadow-xs"
              onSubmit={(event) => event.preventDefault()}
            >
              <label htmlFor="message" className="sr-only">Message your agent</label>
              <Textarea
                id="message"
                name="message"
                placeholder="Message your agent…"
                aria-describedby="connection-note"
                className="max-h-48 min-h-24 resize-none border-0 bg-transparent px-2 py-2 shadow-none focus-visible:border-transparent focus-visible:ring-2 dark:bg-transparent"
              />
              <div className="mt-2 flex items-center justify-between gap-3 pl-2">
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Kbd>Shift</Kbd><span>+</span><Kbd>Enter</Kbd>
                  <span className="ml-1">for a new line</span>
                </p>
                <Button type="submit" size="icon-lg" disabled aria-label="Send message">
                  <ArrowUp aria-hidden="true" />
                </Button>
              </div>
            </form>
            <p id="connection-note" role="status" className="mt-3 text-center text-xs leading-5 text-muted-foreground">
              Your agent isn’t connected yet. Sending will be available once it’s connected.
            </p>
          </div>
        </footer>
      </main>
    </TooltipProvider>
  );
}

export default App;
