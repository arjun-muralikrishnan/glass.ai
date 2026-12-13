"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUp, Sparkles } from "lucide-react";
import {
  generateBoard,
  loadView,
  type BoardMode,
  type BoardPayload,
} from "@/lib/api";
import { Renderer } from "@/lib/catalog";
import { inspirationPreset, trackingPreset, type MockPreset } from "@/lib/presets";

const MODES: { id: BoardMode; label: string }[] = [
  { id: "tracking", label: "Tracking" },
  { id: "inspiration", label: "Inspiration" },
];

type Status = "idle" | "loading" | "submitting" | "ready" | "error";

export default function HomePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const viewId = searchParams.get("view");

  const [mode, setMode] = useState<BoardMode>("tracking");
  const [prompt, setPrompt] = useState("");
  const [board, setBoard] = useState<BoardPayload | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const loadedViewId = useRef<string | null>(null);
  const requestAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!viewId) {
      if (loadedViewId.current) {
        loadedViewId.current = null;
        setBoard(null);
        setError(null);
        setStatus("idle");
      }
      return;
    }
    if (loadedViewId.current === viewId) return;

    const controller = new AbortController();
    requestAbort.current?.abort();
    requestAbort.current = controller;

    setStatus("loading");
    setError(null);

    loadView(viewId, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        loadedViewId.current = viewId;
        setBoard(next);
        setStatus("ready");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setBoard(null);
        setStatus("error");
        setError(
          err instanceof Error ? err.message : "Could not load this view.",
        );
      });

    return () => controller.abort();
  }, [viewId]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || status === "submitting") return;

    const controller = new AbortController();
    requestAbort.current?.abort();
    requestAbort.current = controller;

    setStatus("submitting");
    setError(null);

    try {
      const next = await generateBoard(trimmed, mode, controller.signal);
      loadedViewId.current = next.viewId ?? null;
      setBoard(next);
      setStatus("ready");
      setPrompt("");
      if (next.viewId) {
        router.replace(`?view=${encodeURIComponent(next.viewId)}`);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setStatus(board ? "ready" : "error");
      setError(
        err instanceof Error ? err.message : "Could not generate a board.",
      );
    }
  }

  function loadPreset(modeId: BoardMode, preset: MockPreset) {
    requestAbort.current?.abort();
    loadedViewId.current = null;
    setMode(modeId);
    setBoard({
      prompt: preset.prompt,
      ui: preset.ui,
      state: preset.state,
    });
    setError(null);
    setStatus("ready");
    router.replace("/");
  }

  const busy = status === "loading" || status === "submitting";
  return (
    <div className="relative flex min-h-full flex-1 flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
      >
        <div className="absolute -top-40 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="absolute top-1/3 -left-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="absolute right-0 bottom-0 h-80 w-80 rounded-full bg-fuchsia-500/10 blur-3xl" />
      </div>

      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#07080f]/70 backdrop-blur-2xl">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:gap-4">
          <div className="flex items-center justify-between gap-3 lg:contents">
            <button
              type="button"
              onClick={() => {
                loadedViewId.current = null;
                requestAbort.current?.abort();
                setBoard(null);
                setError(null);
                setStatus("idle");
                router.replace("/");
              }}
              className="flex items-center gap-2.5 rounded-xl text-left"
            >
              <span className="flex size-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
                <Sparkles className="size-4 text-violet-200" aria-hidden />
              </span>
              <span className="text-lg font-semibold tracking-tight text-white">
                Glass
              </span>
            </button>

            <div
              role="radiogroup"
              aria-label="Board type"
              className="flex shrink-0 rounded-full border border-white/10 bg-white/5 p-1"
            >
              {MODES.map((item) => {
                const selected = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMode(item.id)}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                      selected
                        ? "bg-white text-zinc-950 shadow-sm"
                        : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={onSubmit}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1.5 pr-1.5 pl-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl focus-within:border-white/30"
          >
            <label htmlFor="prompt" className="sr-only">
              Prompt
            </label>
            <input
              id="prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Ask Glass to generate a board..."
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-white outline-none placeholder:text-zinc-500"
            />
            <button
              type="submit"
              aria-label="Generate board"
              disabled={busy || prompt.trim().length === 0}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-zinc-950 transition-opacity disabled:opacity-40"
            >
              <ArrowUp className="size-4" aria-hidden />
            </button>
          </form>

          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => loadPreset("tracking", trackingPreset)}
              className="rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1.5 text-sm font-medium text-violet-100 transition-colors hover:bg-violet-400/20"
            >
              Demo: Tracking
            </button>
            <button
              type="button"
              onClick={() => loadPreset("inspiration", inspirationPreset)}
              className="rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1.5 text-sm font-medium text-cyan-100 transition-colors hover:bg-cyan-400/20"
            >
              Demo: Inspiration
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-10">
        {error ? (
          <p
            role="alert"
            className="mb-4 rounded-2xl border border-rose-300/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100 backdrop-blur-xl"
          >
            {error}
          </p>
        ) : null}

        {status === "loading" || status === "submitting" ? (
          <section className="flex flex-1 flex-col justify-center rounded-3xl border border-white/10 bg-white/5 p-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
            <p className="text-sm text-zinc-300">
              {status === "loading" ? "Loading board…" : "Generating board…"}
            </p>
          </section>
        ) : board ? (
          <section className="flex flex-1 flex-col gap-4 rounded-3xl border border-white/10 bg-white/5 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:p-8">
            <div className="flex flex-wrap items-center gap-2 text-xs tracking-wide text-zinc-400 uppercase">
              {board.viewId ? <span>{board.viewId}</span> : null}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {board.prompt ?? "Board"}
            </h1>
            <Renderer ui={board.ui} state={board.state} />
          </section>
        ) : (
          <section className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-white/5 px-6 py-16 text-center backdrop-blur-xl">
            <span className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/10">
              <Sparkles className="size-5 text-violet-200" aria-hidden />
            </span>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Generate a board
            </h1>
            <p className="mt-2 max-w-md text-sm leading-6 text-zinc-400">
              Choose Tracking or Inspiration, then describe the board you want.
              Open a shared link with <span className="text-zinc-200">?view=</span>{" "}
              to load one that already exists.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
