"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Spec } from "@json-render/core";
import { Renderer } from "@/lib/catalog";
import { trackingPreset } from "@/lib/presets";
import {
  deleteView,
  listViews,
  loadView,
  type ViewSummary,
} from "@/lib/api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function GlassDashboard({
  initialUi = trackingPreset.ui as unknown as Spec,
  initialState = trackingPreset.state,
}: {
  initialUi?: Spec | null;
  initialState?: Record<string, unknown>;
}) {
  const safeInitialState = useMemo(
    () =>
      initialState && typeof initialState === "object" && !Array.isArray(initialState)
        ? initialState
        : {},
    [initialState],
  );
  const searchParams = useSearchParams();
  const router = useRouter();
  const viewId = searchParams.get("view");
  const [ui, setUi] = useState<Spec | null>(initialUi);
  const [state, setState] = useState<Record<string, unknown>>(safeInitialState);
  const [viewError, setViewError] = useState<string | null>(null);
  const [isLoadingView, setIsLoadingView] = useState(Boolean(viewId));
  const [views, setViews] = useState<ViewSummary[]>([]);
  const [isLoadingViews, setIsLoadingViews] = useState(true);
  const [deletingViewId, setDeletingViewId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listViews(controller.signal)
      .then(setViews)
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Could not list views", error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingViews(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!viewId) {
      queueMicrotask(() => {
        setViewError(null);
        setIsLoadingView(false);
        setUi(initialUi);
        setState(safeInitialState);
      });
      return;
    }

    const controller = new AbortController();
    queueMicrotask(() => {
      setIsLoadingView(true);
      setViewError(null);
    });

    loadView(viewId, controller.signal)
      .then((board) => {
        setUi(board.ui as unknown as Spec);
        setState(
          board.state && typeof board.state === "object" && !Array.isArray(board.state)
            ? board.state
            : {},
        );
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setViewError(
          error instanceof Error ? error.message : "Could not load this view.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingView(false);
      });

    return () => controller.abort();
  }, [viewId, initialUi, safeInitialState]);

  const openView = (nextViewId: string) => {
    router.push(`/?view=${encodeURIComponent(nextViewId)}`);
  };

  const removeView = async (nextViewId: string) => {
    setDeletingViewId(nextViewId);
    try {
      await deleteView(nextViewId);
      setViews((current) =>
        current.filter((view) => view.view_id !== nextViewId),
      );
      if (viewId === nextViewId) {
        router.push("/");
      }
    } catch (error) {
      setViewError(
        error instanceof Error ? error.message : "Could not delete this view.",
      );
    } finally {
      setDeletingViewId(null);
    }
  };

  const handlers = useMemo(
    () => ({
      log_habit: async (payload: Record<string, unknown>) => {
        const res = await fetch(`${API_URL}/api/habits/log`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            habit_name: payload.habit_name || "Daily Check-In",
            category: payload.category || "general",
            completed: payload.completed ?? true,
          }),
        });
        const data: unknown = await res.json();
        if (
          data &&
          typeof data === "object" &&
          !Array.isArray(data) &&
          "state" in data &&
          data.state &&
          typeof data.state === "object" &&
          !Array.isArray(data.state)
        ) {
          const nextState = data.state as Record<string, unknown>;
          setState((prev) => ({ ...prev, ...nextState }));
        }
      },
      seed_habits: async () => {
        const res = await fetch(`${API_URL}/api/habits/seed`, { method: "POST" });
        const data: unknown = await res.json();
        if (
          data &&
          typeof data === "object" &&
          !Array.isArray(data) &&
          "state" in data &&
          data.state &&
          typeof data.state === "object" &&
          !Array.isArray(data.state)
        ) {
          const nextState = data.state as Record<string, unknown>;
          setState((prev) => ({ ...prev, ...nextState }));
        }
      },
    }),
    [],
  );

  return (
    <div className="flex min-h-screen">
      <aside
        className={`flex shrink-0 flex-col border-r border-white/10 bg-[#0b0d16] transition-all ${
          sidebarCollapsed ? "w-14 p-2" : "w-72 p-4"
        }`}
      >
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mb-2 rounded-lg border border-white/10 px-3 py-2 text-left text-sm font-medium text-white hover:bg-white/5"
        >
          {sidebarCollapsed ? "G" : "glass.ai"}
        </button>
        <button
          type="button"
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setSidebarCollapsed((current) => !current)}
          className="mb-3 self-end rounded-md border border-white/10 px-2 py-1 text-xs text-white/60 hover:bg-white/5"
        >
          {sidebarCollapsed ? "›" : "‹"}
        </button>

        {sidebarCollapsed ? null : (
          <>

        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-white/50">
            Saved views
          </h2>
          {isLoadingViews ? (
            <span className="text-xs text-white/40">Loading</span>
          ) : null}
        </div>

        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {views.map((view) => (
            <div
              key={view.view_id}
              className={`group flex items-center rounded-lg border ${
                viewId === view.view_id
                  ? "border-white/15 bg-white/10"
                  : "border-transparent hover:border-white/10 hover:bg-white/5"
              }`}
            >
              <button
                type="button"
                onClick={() => openView(view.view_id)}
                className="min-w-0 flex-1 px-3 py-2 text-left"
              >
                <span className="block truncate text-sm text-white">
                  {view.prompt?.trim() || `View ${view.view_id}`}
                </span>
                <span className="mt-0.5 block truncate text-xs text-white/40">
                  {view.view_id}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Delete view ${view.view_id}`}
                onClick={() => void removeView(view.view_id)}
                disabled={deletingViewId === view.view_id}
                className="mr-2 rounded px-2 py-1 text-xs text-white/40 hover:bg-red-500/20 hover:text-red-200 disabled:opacity-40"
              >
                {deletingViewId === view.view_id ? "…" : "Delete"}
              </button>
            </div>
          ))}
          {!isLoadingViews && views.length === 0 ? (
            <p className="px-3 py-2 text-sm text-white/40">No saved views.</p>
          ) : null}
        </nav>
          </>
        )}
      </aside>

      <main className="min-w-0 flex-1 p-6">
        {isLoadingView ? (
          <div className="flex min-h-40 items-center justify-center text-sm text-white/60">
            Loading view…
          </div>
        ) : viewError ? (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            {viewError}
          </div>
        ) : null}
        <Renderer
          ui={ui}
          state={state}
        onAction={async (actionName, payload) => {
            if (actionName === "log_habit") {
            await handlers.log_habit(payload ?? {});
            } else if (actionName === "seed_habits") {
              await handlers.seed_habits();
            }
          }}
        />
      </main>
    </div>
  );
}
