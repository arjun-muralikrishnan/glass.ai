"use client";

import { useEffect, useMemo, useState } from "react";
import type { Spec } from "@json-render/core";
import { createStateStore } from "@json-render/core";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { glassRegistry } from "@/lib/catalog";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function GlassDashboard({
  initialUi,
  initialState,
}: {
  initialUi: Spec | null;
  initialState: Record<string, unknown>;
}) {
  const [ui] = useState<Spec | null>(initialUi);
  const [state, setState] = useState<Record<string, unknown>>(initialState);
  const store = useMemo(
    () => createStateStore(initialState),
    // The provider is intentionally initialized once per dashboard instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    store.update(state);
  }, [state, store]);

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
          store.update(nextState);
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
          store.update(nextState);
        }
      },
    }),
    [store],
  );

  return (
    <JSONUIProvider registry={glassRegistry} store={store} handlers={handlers}>
      <Renderer spec={ui} registry={glassRegistry} />
    </JSONUIProvider>
  );
}
