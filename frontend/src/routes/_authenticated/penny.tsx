import { createFileRoute } from "@tanstack/react-router";
import { Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { useApp } from "@/components/app/app-context";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/penny")({
  head: () => ({ meta: [{ title: "Penny AI — Pennywise" }] }),
  component: Penny,
});

interface Msg { role: "user" | "assistant"; content: string }
const STORE = "pennywise-penny-chat";
const SUGGESTIONS = ["How did I do this month?", "Where can I cut spending?", "Am I on track with my budget?", "Give me a savings plan for my goals"];

function Penny() {
  const { ym } = useApp();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { setMessages(JSON.parse(sessionStorage.getItem(STORE) ?? "[]") as Msg[]); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(messages.slice(-30)));
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const ask = async (text: string) => {
    const message = text.trim();
    if (message === "" || busy) return;
    const history = messages.slice(-10);
    setMessages((m) => [...m, { role: "user", content: message }, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    const append = (delta: string) => setMessages((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, content: x.content + delta } : x)));
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch(`${import.meta.env["VITE_BACKEND_URL"]}/api/penny/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ message, history, year: ym.year, month: ym.month }),
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.detail ?? "Penny is unavailable right now.");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const payload = part.replace(/^data: /, "");
          if (payload === "[DONE]") continue;
          const evt = JSON.parse(payload) as { delta?: string; error?: string };
          if (evt.error) append(evt.error);
          if (evt.delta) append(evt.delta);
        }
      }
    } catch (e) {
      append(e instanceof Error ? e.message : "Penny is unavailable right now.");
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => { e.preventDefault(); void ask(input); };

  return (
    <>
      <PageHeader title={<span className="inline-flex items-center gap-3">Penny AI <Sparkles className="size-7 text-primary" /></span>} subtitle="Your friendly money assistant — ask about your spending, budgets and goals." showMonth />
      <section className="pw-card flex min-h-[60vh] flex-col p-4 sm:p-6">
        <p className="mb-3 text-xs uppercase tracking-wide text-muted-foreground" data-testid="penny-ai-label">Real AI · Gemini 3 Flash · reads your own records for the selected month from Supabase (RLS-protected)</p>
        <div className="flex-1 space-y-4 overflow-y-auto pr-1" data-testid="penny-messages">
          {messages.length === 0 && (
            <div className="grid gap-3 py-8 text-center">
              <p className="font-serif text-2xl font-semibold">Hi! I'm Penny.</p>
              <p className="text-muted-foreground">Try one of these:</p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s, i) => (
                  <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border bg-secondary px-4 py-2 text-sm text-secondary-foreground transition-colors hover:bg-accent" data-testid={`penny-suggestion-${i}`}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={cn("max-w-[85%] rounded-3xl px-5 py-3", m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground")} data-testid={`penny-msg-${m.role}`}>
              {m.role === "assistant" ? (
                <div className="prose prose-sm max-w-none [&_li]:my-0.5 [&_ul]:list-disc [&_ul]:pl-5">{m.content === "" ? <span className="animate-pulse">Penny is thinking…</span> : <ReactMarkdown>{m.content}</ReactMarkdown>}</div>
              ) : m.content}
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <form onSubmit={onSubmit} className="mt-4 flex items-end gap-2">
          <Textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) onSubmit(e); }} placeholder="Ask Penny anything about your money…" rows={2} maxLength={2000} className="min-h-12 resize-none rounded-3xl" data-testid="penny-input" />
          <Button type="submit" disabled={busy || input.trim() === ""} className="size-12 rounded-full" aria-label="Send" data-testid="penny-send-btn"><Send /></Button>
        </form>
        {messages.length > 0 && <button type="button" onClick={() => setMessages([])} className="mt-2 self-start text-xs text-muted-foreground hover:underline" data-testid="penny-clear-btn">Clear conversation</button>}
      </section>
    </>
  );
}
