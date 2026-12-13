"use client";

import { useMemo, useState } from "react";
import {
  defineCatalog,
  defineSchema,
  type FlatElement,
  type Spec,
} from "@json-render/core";
import {
  JSONUIProvider,
  Renderer as JsonRenderer,
  defineRegistry,
  flatToTree,
  useActions,
  useStateStore,
} from "@json-render/react";
import { z } from "zod";

export const schema = defineSchema((s) => ({
  spec: s.object({
    root: s.object({
      type: s.ref("catalog.components"),
      props: s.propsOf("catalog.components"),
      children: s.array(s.string()),
    }),
  }),
  catalog: s.object({
    components: s.map({
      props: s.zod(),
      description: s.string(),
    }),
    actions: s.map({
      description: s.string(),
    }),
  }),
}));

export const glassCatalog = defineCatalog(schema, {
  components: {
    Stack: {
      props: z.object({
        direction: z.enum(["row", "col"]),
        gap: z.enum(["sm", "md", "lg"]).optional(),
      }),
      description: "Arrange children vertically or horizontally.",
    },
    Grid: {
      props: z.object({
        cols: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      }),
      description: "Arrange children in a 1, 2, or 3 column grid.",
    },
    MetricCard: {
      props: z.object({
        label: z.string(),
        value: z.union([z.string(), z.number()]),
        delta: z.string().optional(),
      }),
      description: "Show a label and key value.",
    },
    HabitCalendar: {
      props: z.object({
        title: z.string(),
        dataKey: z.string(),
      }),
      description: "Show habit completion from state.",
    },
    ProgressBar: {
      props: z.object({
        label: z.string(),
        value: z.number(),
        max: z.number(),
      }),
      description: "Show progress toward a maximum.",
    },
    PinBoard: {
      props: z.object({
        dataKey: z.string(),
      }),
      description: "Reorder, pin, and remove items from state.",
    },
    FilterTabs: {
      props: z.object({
        options: z.array(z.string()),
        bindPath: z.string(),
      }),
      description: "Choose one string filter and bind it to state.",
    },
    ActionButton: {
      props: z.object({
        label: z.string(),
        actionName: z.string(),
        payload: z.record(z.string(), z.unknown()).optional(),
      }),
      description: "Trigger a named client or backend action.",
    },
  },
  actions: {},
});
export const catalog = glassCatalog;

function statePath(key: string) {
  return key.startsWith("/") ? key : `/${key}`;
}

function Stack({
  props,
  children,
}: {
  props: { direction: "row" | "col"; gap?: "sm" | "md" | "lg" };
  children?: React.ReactNode;
}) {
  const gap = { sm: "gap-2", md: "gap-4", lg: "gap-6" }[props.gap ?? "md"];
  return (
    <div
      className={`flex ${props.direction === "row" ? "flex-row flex-wrap" : "flex-col"} ${gap}`}
    >
      {children}
    </div>
  );
}

function Grid({
  props,
  children,
}: {
  props: { cols: 1 | 2 | 3 };
  children?: React.ReactNode;
}) {
  const cols = String(props.cols);
  const gridCols =
    cols === "1"
      ? "sm:grid-cols-1"
      : cols === "2"
        ? "sm:grid-cols-2"
        : "sm:grid-cols-3";
  return (
    <div className={`grid grid-cols-1 ${gridCols} gap-3`}>{children}</div>
  );
}

function MetricCard({
  props,
}: {
  props: { label: string; value: string | number; delta?: string };
}) {
  return (
    <article className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
        {props.label}
      </p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="text-2xl font-semibold text-white">{props.value}</p>
        {props.delta ? (
          <p className="text-sm text-emerald-300">{props.delta}</p>
        ) : null}
      </div>
    </article>
  );
}

type HabitEntry = { date: string; completed: boolean; count?: number };

function HabitCalendar({
  props,
}: {
  props: { title: string; dataKey: string };
}) {
  const { get } = useStateStore();
  const data = get(statePath(props.dataKey));
  const entries = Array.isArray(data) ? (data as HabitEntry[]) : [];

  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <h3 className="mb-3 text-sm font-semibold text-white">{props.title}</h3>
      <div className="grid grid-cols-7 gap-1.5">
        {entries.map((entry, index) => {
          const count = entry.count ?? (entry.completed ? 1 : 0);
          const level =
            count >= 4
              ? "bg-violet-400"
              : count >= 3
                ? "bg-violet-500"
                : count >= 2
                  ? "bg-violet-700"
                  : entry.completed
                    ? "bg-violet-900"
                    : "bg-white/10";
          return (
            <span
              key={`${entry.date}-${index}`}
              title={`${entry.date}: ${count}`}
              className={`aspect-square rounded-md ${level}`}
            />
          );
        })}
      </div>
    </section>
  );
}

function ProgressBar({
  props,
}: {
  props: { label: string; value: number; max: number };
}) {
  const percent =
    props.max > 0
      ? Math.max(0, Math.min(100, (props.value / props.max) * 100))
      : 0;
  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-white">{props.label}</span>
        <span className="text-zinc-400">
          {props.value}/{props.max}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-violet-400"
          style={{ width: `${percent}%` }}
        />
      </div>
    </section>
  );
}

type Pin = {
  id: string;
  title: string;
  url: string;
  snippet: string;
  image?: string;
};

function PinBoard({ props }: { props: { dataKey: string } }) {
  const { get, set } = useStateStore();
  const path = statePath(props.dataKey);
  const pins = useMemo(() => {
    const data = get(path);
    return Array.isArray(data) ? (data as Pin[]) : [];
  }, [get, path]);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  function move(fromId: string, toId: string) {
    if (fromId === toId) return;
    const from = pins.findIndex((item) => item.id === fromId);
    const to = pins.findIndex((item) => item.id === toId);
    if (from < 0 || to < 0) return;
    const next = [...pins];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    set(path, next);
  }

  function moveBy(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= pins.length) return;
    const next = [...pins];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    set(path, next);
  }

  function pinFirst(index: number) {
    if (index === 0) return;
    const next = [...pins];
    const [item] = next.splice(index, 1);
    next.unshift(item);
    set(path, next);
  }

  function remove(id: string) {
    set(path, pins.filter((item) => item.id !== id));
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {pins.map((pin, index) => (
        <article
          key={pin.id}
          draggable
          onDragStart={() => setDraggedId(pin.id)}
          onDragOver={(event) => event.preventDefault()}
          onDrop={() => {
            if (draggedId) move(draggedId, pin.id);
            setDraggedId(null);
          }}
          className="overflow-hidden rounded-2xl border border-white/10 bg-white/5"
        >
          {pin.image ? (
            // External result images are user-provided and intentionally not preprocessed by Next.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pin.image}
              alt=""
              className="h-32 w-full object-cover"
            />
          ) : null}
          <div className="p-4">
            <a
              href={pin.url}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-white hover:text-violet-200"
            >
              {pin.title}
            </a>
            {pin.snippet ? (
              <p className="mt-2 line-clamp-3 text-sm text-zinc-400">
                {pin.snippet}
              </p>
            ) : null}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => moveBy(index, -1)}
                disabled={index === 0}
                className="rounded-lg border border-white/10 px-2 py-1 text-xs text-zinc-300 disabled:opacity-30"
              >
                Up
              </button>
              <button
                type="button"
                onClick={() => moveBy(index, 1)}
                disabled={index === pins.length - 1}
                className="rounded-lg border border-white/10 px-2 py-1 text-xs text-zinc-300 disabled:opacity-30"
              >
                Down
              </button>
              <button
                type="button"
                onClick={() => pinFirst(index)}
                className="rounded-lg border border-violet-400/30 px-2 py-1 text-xs text-violet-200"
              >
                Pin
              </button>
              <button
                type="button"
                onClick={() => remove(pin.id)}
                className="ml-auto rounded-lg border border-rose-400/30 px-2 py-1 text-xs text-rose-200"
              >
                Remove
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function FilterTabs({
  props,
}: {
  props: { options: string[]; bindPath: string };
}) {
  const { get, set } = useStateStore();
  const path = statePath(props.bindPath);
  const selected = get(path);

  return (
    <div className="flex flex-wrap gap-2">
      {props.options.map((option) => {
        const active = selected === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => set(path, option)}
            className={`rounded-full px-3 py-1.5 text-sm ${
              active
                ? "bg-white text-zinc-950"
                : "border border-white/10 bg-white/5 text-zinc-300"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

function ActionButton({
  props,
}: {
  props: { label: string; actionName: string; payload?: Record<string, unknown> };
}) {
  const actions = useActions();
  return (
    <button
      type="button"
      onClick={() =>
        void actions.execute({
          action: props.actionName,
          params: props.payload,
        })
      }
      className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-950"
    >
      {props.label}
    </button>
  );
}

export const { registry } = defineRegistry(catalog, {
  components: {
    Stack,
    Grid,
    MetricCard,
    HabitCalendar,
    ProgressBar,
    PinBoard,
    FilterTabs,
    ActionButton,
  },
  actions: {},
});

export const glassRegistry = registry;

function normalizeSpec(
  ui: Record<string, unknown> | FlatElement[] | Spec | null,
): Spec | null {
  if (!ui) return null;
  if (Array.isArray(ui)) {
    return flatToTree(ui);
  }
  if (typeof ui.elements === "object" && ui.elements !== null) {
    if (Array.isArray(ui.elements)) {
      return flatToTree(ui.elements as FlatElement[]);
    }
    const elements = ui.elements as Record<string, unknown>;
    const normalized: Record<
      string,
      {
        type: string;
        props: Record<string, unknown>;
        children?: string[];
        visible?: unknown;
        on?: unknown;
      }
    > = {};

    const flattenElement = (
      key: string,
      element: unknown,
    ): string => {
      if (!element || typeof element !== "object" || Array.isArray(element)) {
        return key;
      }

      const node = element as Record<string, unknown>;
      const type = typeof node.type === "string" ? node.type : "Stack";
      const props =
        node.props && typeof node.props === "object" && !Array.isArray(node.props)
          ? node.props as Record<string, unknown>
          : {};
      const childKeys: string[] = [];

      if (Array.isArray(node.children)) {
        node.children.forEach((child, index) => {
          if (typeof child === "string") {
            childKeys.push(child);
            return;
          }
          if (child && typeof child === "object" && !Array.isArray(child)) {
            const childNode = child as Record<string, unknown>;
            const childType =
              typeof childNode.type === "string" ? childNode.type : "Stack";
            let childKey = `${key}_${childType}_${index}`;
            let suffix = 1;
            while (normalized[childKey]) {
              childKey = `${key}_${childType}_${index}_${suffix}`;
              suffix += 1;
            }
            flattenElement(childKey, child);
            childKeys.push(childKey);
          }
        });
      }

      normalized[key] = {
        type,
        props,
        ...(childKeys.length ? { children: childKeys } : {}),
        ...(node.visible !== undefined ? { visible: node.visible } : {}),
        ...(node.on !== undefined ? { on: node.on } : {}),
      };
      return key;
    };

    for (const [key, element] of Object.entries(elements)) {
      flattenElement(key, element);
    }
    for (const [key, element] of Object.entries(elements)) {
      if (!element || typeof element !== "object" || Array.isArray(element)) continue;
      const parentKey = (element as Record<string, unknown>).parentKey;
      if (
        typeof parentKey === "string" &&
        normalized[parentKey] &&
        normalized[key]
      ) {
        (normalized[parentKey].children ??= []).push(key);
      }
    }

    return {
      root: typeof ui.root === "string" ? ui.root : Object.keys(normalized)[0] ?? "",
      elements: normalized as Spec["elements"],
    };
  }
  return null;
}

function collectActionNames(
  ui: Record<string, unknown> | FlatElement[] | Spec | null,
) {
  if (!ui) return [];
  if (Array.isArray(ui)) {
    return ui
      .map((element) => element.props?.actionName)
      .filter((name): name is string => typeof name === "string");
  }
  if (typeof ui.elements === "object" && ui.elements !== null) {
    const actionNames = new Set<string>();

    const collectElement = (element: unknown): void => {
      if (!element || typeof element !== "object" || Array.isArray(element)) return;
      const node = element as Record<string, unknown>;
      if (node.props && typeof node.props === "object" && !Array.isArray(node.props)) {
        const actionName = (node.props as Record<string, unknown>).actionName;
        if (typeof actionName === "string") actionNames.add(actionName);
      }
      if (Array.isArray(node.children)) {
        node.children.forEach((child) => {
          if (typeof child === "object" && child !== null) collectElement(child);
        });
      }
    };

    Object.values(ui.elements).forEach(collectElement);
    return Array.from(actionNames);
  }
  return [];
}

export function Renderer({
  ui,
  state,
  onAction,
}: {
  ui: Record<string, unknown> | FlatElement[] | Spec | null;
  state: Record<string, unknown>;
  onAction?: (
    actionName: string,
    payload?: Record<string, unknown>,
  ) => void | Promise<void>;
}) {
  const spec = useMemo(() => normalizeSpec(ui), [ui]);
  const actionNames = useMemo(
    () => collectActionNames(ui),
    [ui],
  );
  const handlers = useMemo(
    () =>
      Object.fromEntries(
        actionNames.map((name) => [
          name,
          async (params: Record<string, unknown>) => {
            await onAction?.(name, params);
          },
        ]),
      ),
    [actionNames, onAction],
  );

  if (!spec) return null;

  return (
    <JSONUIProvider
      key={JSON.stringify(state)}
      registry={registry}
      initialState={state}
      handlers={handlers}
    >
      <JsonRenderer spec={spec} registry={registry} />
    </JSONUIProvider>
  );
}
