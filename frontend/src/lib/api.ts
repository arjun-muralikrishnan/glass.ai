export type BoardMode = "tracking" | "inspiration";

export interface GenerateRequest {
  prompt: string;
  mode?: BoardMode;
}

export interface PinItem {
  id: string;
  title: string;
  url: string;
  snippet: string;
  image?: string;
}

export interface SerpstackResult {
  title?: string;
  link?: string;
  url?: string;
  snippet?: string;
  position?: number;
  thumbnail?: string;
  image?: string;
}

export interface GenerateResponse {
  view_id: string;
  url: string;
  ui: Record<string, unknown>;
  state: Record<string, unknown>;
  prompt?: string;
}

export type BoardPayload = {
  prompt?: string;
  viewId?: string;
  url?: string;
  ui: Record<string, unknown>;
  state: Record<string, unknown>;
};

export interface ViewSummary {
  view_id: string;
  prompt: string | null;
  created_at: string;
}

function apiBase(): string {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!base) {
    throw new Error("Set NEXT_PUBLIC_API_URL to reach the glass.ai API.");
  }
  return base;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("The API returned a response that was not JSON.");
  }
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new Error(`The API response is missing ${label}.`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mapPins(
  existing: unknown,
  serpstack: unknown,
  searchResults: unknown,
): PinItem[] {
  if (Array.isArray(existing)) {
    return existing.flatMap((item, index) => {
      if (!isRecord(item)) return [];
      return [{
        id: typeof item.id === "string" ? item.id : `pin-${index + 1}`,
        title: typeof item.title === "string" ? item.title : "",
        url:
          typeof item.url === "string"
            ? item.url
            : typeof item.link === "string"
              ? item.link
              : "",
        snippet: typeof item.snippet === "string" ? item.snippet : "",
        ...(typeof item.image === "string" ? { image: item.image } :
          typeof item.thumbnail === "string" ? { image: item.thumbnail } : {}),
      }];
    });
  }

  let results: unknown = searchResults;
  if (Array.isArray(serpstack)) {
    results = serpstack;
  } else if (isRecord(serpstack)) {
    results =
      serpstack.organic_results ??
      serpstack.results ??
      searchResults;
  }
  if (!Array.isArray(results)) return [];

  return results.flatMap((item, index) => {
    if (!isRecord(item)) return [];
    const title = typeof item.title === "string" ? item.title : "";
    const url =
      typeof item.link === "string"
        ? item.link
        : typeof item.url === "string"
          ? item.url
          : "";
    const snippet = typeof item.snippet === "string" ? item.snippet : "";
    const image =
      typeof item.thumbnail === "string"
        ? item.thumbnail
        : typeof item.image === "string"
          ? item.image
          : undefined;
    return [{
      id:
        typeof item.id === "string"
          ? item.id
          : `search-${index + 1}`,
      title,
      url,
      snippet,
      ...(image ? { image } : {}),
    }];
  });
}

function toBoard(body: unknown, viewId?: string): BoardPayload {
  const record = asRecord(body, "a board payload");
  const ui = asRecord(record.ui, "ui");
  const state = asRecord(record.state, "state");
  state.pins = mapPins(
    state.pins,
    state.serpstack ?? record.serpstack,
    state.search_results ?? record.search_results,
  );
  const prompt = typeof record.prompt === "string" ? record.prompt : undefined;
  const url = typeof record.url === "string" ? record.url : undefined;
  const idFromBody =
    typeof record.view_id === "string" ? record.view_id : undefined;

  return {
    prompt,
    url,
    viewId: idFromBody ?? viewId,
    ui,
    state,
  };
}

export async function loadView(
  viewId: string,
  signal?: AbortSignal,
): Promise<BoardPayload> {
  const response = await fetch(
    `${apiBase()}/api/views/${encodeURIComponent(viewId)}`,
    { signal },
  );
  const body = await readBody(response);
  if (!response.ok) {
    throw new Error(`Could not load this view (${response.status}).`);
  }
  return toBoard(body, viewId);
}

export async function listViews(
  signal?: AbortSignal,
): Promise<ViewSummary[]> {
  const response = await fetch(`${apiBase()}/api/views`, { signal });
  const body = await readBody(response);
  if (!response.ok) {
    throw new Error(`Could not list views (${response.status}).`);
  }
  const record = asRecord(body, "a view list");
  if (!Array.isArray(record.views)) return [];
  return record.views.flatMap((item): ViewSummary[] => {
    if (!isRecord(item)) return [];
    if (typeof item.view_id !== "string") return [];
    return [{
      view_id: item.view_id,
      prompt: typeof item.prompt === "string" ? item.prompt : null,
      created_at:
        typeof item.created_at === "string" ? item.created_at : "",
    }];
  });
}

export async function deleteView(
  viewId: string,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(
    `${apiBase()}/api/views/${encodeURIComponent(viewId)}`,
    { method: "DELETE", signal },
  );
  const body = await readBody(response);
  if (!response.ok) {
    const record = isRecord(body) ? body : null;
    throw new Error(
      typeof record?.detail === "string"
        ? record.detail
        : `Could not delete view (${response.status}).`,
    );
  }
}

export async function generateBoard(
  prompt: string,
  mode: BoardMode,
  signal?: AbortSignal,
): Promise<BoardPayload> {
  const request: GenerateRequest = { prompt, mode };
  const response = await fetch(`${apiBase()}/api/generate-ui`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  const body = await readBody(response);
  if (!response.ok) {
    throw new Error(`Could not generate a board (${response.status}).`);
  }
  return toBoard(body);
}
