import os
import uuid
import json
import sqlite3
from datetime import datetime, timedelta
from typing import Optional, Literal
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# ==============================================================================
# Configuration (Set via environment variables or .env)
# ==============================================================================
MAC_OLLAMA_URL = os.getenv("MAC_OLLAMA_URL", "http://100.x.y.z:11434/api/chat")
MODEL_NAME = os.getenv("OLLAMA_MODEL", "gemma4:12b-mlx")
SERPSTACK_API_KEY = os.getenv("SERPSTACK_API_KEY", "")
FRONTEND_BASE_URL = os.getenv("FRONTEND_BASE_URL", "http://100.a.b.c:8000")
DB_PATH = os.getenv("DB_PATH", "glass.db")

app = FastAPI(title="glass.ai Generative UI Orchestrator")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://axnmerslrhuq.objectstorage.us-chicago-1.oci.customer-oci.com",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==============================================================================
# Lightweight SQLite Storage (Persists Siri & Generated Views)
# ==============================================================================
# Add inside init_db()
def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS views (
                view_id TEXT PRIMARY KEY,
                prompt TEXT,
                ui_json TEXT,
                state_json TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS habit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                habit_name TEXT NOT NULL,
                category TEXT DEFAULT 'general',
                log_date TEXT NOT NULL,
                completed INTEGER DEFAULT 1,
                UNIQUE(habit_name, log_date)
            )
        """)

init_db()

class HabitLogRequest(BaseModel):
    habit_name: str
    category: str = "general"
    log_date: Optional[str] = None  # Defaults to today (YYYY-MM-DD)
    completed: bool = True


# ==============================================================================
# Tools Exposed to Gemma 4 (Data lives in `state`, saving LLM output tokens)
# ==============================================================================
async def search_web_serpstack(query: str, num: int = 8) -> list[dict]:
    """Queries Serpstack and normalizes results into `PinBoard` card items."""
    if not SERPSTACK_API_KEY:
        # Safe fallback if key isn't configured yet
        return [
            {
                "id": f"mock-{i}",
                "title": f"Sample Result {i+1} for '{query}'",
                "url": "https://example.com",
                "snippet": "Set SERPSTACK_API_KEY on the OCI server to fetch live Google results.",
                "image": None,
            }
            for i in range(3)
        ]

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            "http://apilayer.net",
            params={
                "access_key": SERPSTACK_API_KEY,
                "query": query,
                "num": num,
            },
        )
        resp.raise_for_status()
        data = resp.json()

    pins = []
    for idx, item in enumerate(data.get("organic_results", [])[:num]):
        pins.append({
            "id": f"pin-{idx}-{uuid.uuid4().hex[:4]}",
            "title": item.get("title", "Untitled"),
            "url": item.get("url", ""),
            "snippet": item.get("snippet", ""),
            "image": item.get("thumbnail") or None,
        })
    return pins


def get_tracking_data(category: str = "all") -> dict:
    """Aggregates real habit logs from SQLite for HabitCalendar & MetricCards."""
    today = datetime.utcnow().date()
    start_date = (today - timedelta(days=13)).isoformat()

    with sqlite3.connect(DB_PATH) as conn:
        if category and category.lower() != "all":
            rows = conn.execute(
                """
                SELECT log_date, SUM(completed) as count
                FROM habit_logs
                WHERE log_date >= ? AND LOWER(category) = LOWER(?)
                GROUP BY log_date
                """,
                (start_date, category),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT log_date, SUM(completed) as count
                FROM habit_logs
                WHERE log_date >= ?
                GROUP BY log_date
                """,
                (start_date,),
            ).fetchall()

    counts_by_date = {row[0]: row[1] for row in rows}
    calendar_days = []
    completed_days = 0

    for i in range(13, -1, -1):
        day_str = (today - timedelta(days=i)).isoformat()
        count = counts_by_date.get(day_str, 0)
        is_done = count > 0
        if is_done:
            completed_days += 1
        calendar_days.append({
            "date": day_str,
            "completed": is_done,
            "count": count,
        })

    # Calculate consecutive streak ending today (or yesterday if today isn't logged yet)
    streak = 0
    check_day = today
    if counts_by_date.get(today.isoformat(), 0) == 0:
        check_day = today - timedelta(days=1)

    while counts_by_date.get(check_day.isoformat(), 0) > 0:
        streak += 1
        check_day -= timedelta(days=1)

    completion_pct = round((completed_days / 14) * 100)

    return {
        "streak": streak,
        "completion_rate": f"{completion_pct}%",
        "habit_logs": calendar_days,
        "goal_progress": completed_days,
        "goal_max": 14,
    }


# ==============================================================================
# Token-Optimized Gemma 4 System Prompt (~380 tokens)
# ==============================================================================
GLASS_SYSTEM_PROMPT = """
You are glass.ai, a Declarative Generative UI engine. Output ONLY valid JSON matching this schema:
{
  "root": "main",
  "elements": {
    "main": { "type": "Stack", "props": { "direction": "col", "gap": "md" }, "children": ["..."] }
  }
}

STRICT RULES:
1. Call `search_web` for inspiration/ideas/recipes; call `get_tracking_data` for habits/goals/streaks.
2. NEVER generate data arrays inside `elements`. Reference backend state keys instead:
   - `PinBoard` uses `"dataKey": "pins"`
   - `HabitCalendar` uses `"dataKey": "habit_logs"`
3. Use ONLY these 8 primitives and props:
   - `Stack`: { "direction": "row"|"col", "gap": "sm"|"md"|"lg" } (has `children`)
   - `Grid`: { "cols": 1|2|3 } (has `children`)
   - `MetricCard`: { "label": string, "value": string|number, "delta"?: string }
   - `HabitCalendar`: { "title": string, "dataKey": "habit_logs" }
   - `ProgressBar`: { "label": string, "value": number, "max": number }
   - `PinBoard`: { "dataKey": "pins" }
   - `FilterTabs`: { "options": string[], "bindPath": string }
   - `ActionButton`: { "label": string, "actionName": "log_habit"|"seed_habits", "payload"?: { "habit_name": string, "category": string } }
4. Return raw JSON only. No markdown fences or prose.
5. Match tracker dimensions to the data and use real values:
   - `HabitCalendar` must use exactly the `"habit_logs"` array returned by `get_tracking_data`.
   - The calendar must contain exactly 14 entries: one entry for each of the last 14 UTC dates.
   - `MetricCard.value` must come from actual returned state; never invent counts or rates.
   - `ProgressBar.value` must be less than or equal to `ProgressBar.max`; use returned `goal_progress` for value and `goal_max` for max when tracking habits.
   - If a category or unit is requested, label it accurately and use the matching tracker state and dimension.
   - Never claim a streak, completion rate, count, or goal that is not present in returned state.
   - When dimensions are unknown, omit the numeric card or progress bar rather than inventing a value.
""".strip()

TOOLS_SCHEMA = [
    {
        "type": "function",
        "function": {
            "name": "search_web",
            "description": "Search the web for inspiration, ideas, or recipes.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Search query.",
                    },
                    "num": {
                        "type": "integer",
                        "description": "Maximum number of results.",
                        "default": 8,
                    },
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_tracking_data",
            "description": "Get habit tracking, streak, completion, and calendar data.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category": {
                        "type": "string",
                        "description": "Habit category, or all.",
                        "default": "all",
                    },
                },
            },
        },
    },
]

# ==============================================================================
# API Routes
# ==============================================================================
class GenerateRequest(BaseModel):
    prompt: str
    mode: Optional[Literal["tracking", "inspiration"]] = None


@app.post("/api/generate-ui")
async def generate_ui(req: GenerateRequest):
    user_content = req.prompt
    if req.mode:
        user_content = f"[Preferred Mode: {req.mode}] {req.prompt}"

    messages = [
        {"role": "system", "content": GLASS_SYSTEM_PROMPT},
        {"role": "user", "content": user_content},
    ]
    state: dict = {}

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            # Turn 1: Let Gemma 4 decide which tool to call
            res = await client.post(
                MAC_OLLAMA_URL,
                json={
                    "model": MODEL_NAME,
                    "messages": messages,
                    "tools": TOOLS_SCHEMA,
                    "stream": False,
                },
            )
            res.raise_for_status()
            msg = res.json()["message"]
            messages.append(msg)

            # Turn 2: Execute requested tool(s) on OCI and store payload in `state`
            if msg.get("tool_calls"):
                for call in msg["tool_calls"]:
                    fn_name = call["function"]["name"]
                    args = call["function"].get("arguments", {})
                    if isinstance(args, str):
                        args = json.loads(args)

                    if fn_name == "search_web":
                        pins = await search_web_serpstack(args.get("query", req.prompt))
                        state["pins"] = pins
                        # Send only compact titles back to Gemma 4 so it stays fast & low-token
                        summary = [{"title": p["title"]} for p in pins]
                        messages.append({"role": "tool", "content": json.dumps({"count": len(pins), "results": summary})})

                    elif fn_name == "get_tracking_data":
                        tracking = get_tracking_data(args.get("category", "all"))
                        state.update(tracking)
                        messages.append({"role": "tool", "content": json.dumps(tracking)})

                # Turn 3: Generate the compact UI layout JSON
                res = await client.post(
                    MAC_OLLAMA_URL,
                    json={
                        "model": MODEL_NAME,
                        "messages": messages,
                        "format": "json",
                        "stream": False,
                    },
                )
                res.raise_for_status()
                ui_spec = json.loads(res.json()["message"]["content"])
            else:
                ui_spec = json.loads(msg["content"])

    except httpx.ConnectError:
        raise HTTPException(status_code=503, detail="MacBook Pro Ollama node unreachable over Tailscale.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Generation failed: {str(e)}")

    view_id = uuid.uuid4().hex[:8]
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO views (view_id, prompt, ui_json, state_json) VALUES (?, ?, ?, ?)",
            (view_id, req.prompt, json.dumps(ui_spec), json.dumps(state)),
        )

    # Works for both OCI Object Storage (.../index.html?view=id) and FastAPI static mount (.../?view=id)
    separator = "&" if "?" in FRONTEND_BASE_URL else "?"
    view_url = f"{FRONTEND_BASE_URL}{separator}view={view_id}"

    return {
        "view_id": view_id,
        "url": view_url,
        "ui": ui_spec,
        "state": state,
    }


@app.get("/api/views/{view_id}")
def get_view(view_id: str):
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute(
        "SELECT view_id, prompt, ui_json, state_json, created_at FROM views WHERE view_id = ?",
        (view_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="View not found")
        return {
        "view_id": row[0],
        "prompt": row[1],
        "ui": json.loads(row[2]),
        "state": json.loads(row[3]),
        "created_at": row[4],
        }


@app.get("/api/views")
def list_views():
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            """
            SELECT view_id, prompt, created_at
            FROM views
            ORDER BY created_at DESC
            """
        ).fetchall()
    return {
        "views": [
            {
                "view_id": row[0],
                "prompt": row[1],
                "created_at": row[2],
            }
            for row in rows
        ]
    }


@app.delete("/api/views/{view_id}")
def delete_view(view_id: str):
    with sqlite3.connect(DB_PATH) as conn:
        cursor = conn.execute(
            "DELETE FROM views WHERE view_id = ?",
            (view_id,),
        )
    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="View not found")
    return {"status": "deleted", "view_id": view_id}


@app.post("/api/habits/log")
def log_habit(req: HabitLogRequest):
    """Upserts a habit check-in and returns refreshed tracking state."""
    target_date = req.log_date or datetime.utcnow().date().isoformat()
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            INSERT INTO habit_logs (habit_name, category, log_date, completed)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(habit_name, log_date)
            DO UPDATE SET completed = excluded.completed, category = excluded.category
            """,
            (req.habit_name, req.category, target_date, int(req.completed)),
        )
    return {
        "status": "ok",
        "logged": {"habit_name": req.habit_name, "date": target_date, "completed": req.completed},
        "state": get_tracking_data(req.category),
    }


@app.post("/api/habits/seed")
def seed_habits():
    """Seeds 14 days of sample habit data into SQLite for immediate testing."""
    today = datetime.utcnow().date()
    sample_habits = [
        ("Morning Workout", "fitness"),
        ("Read 20 Pages", "learning"),
        ("No Late Sugar", "health"),
    ]
    inserted = 0
    with sqlite3.connect(DB_PATH) as conn:
        for i in range(14):
            day_str = (today - timedelta(days=i)).isoformat()
            for idx, (name, cat) in enumerate(sample_habits):
                # Create a realistic pattern (skips every 4th day on one habit)
                done = 1 if (i + idx) % 4 != 0 else 0
                conn.execute(
                    """
                    INSERT INTO habit_logs (habit_name, category, log_date, completed)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(habit_name, log_date)
                    DO UPDATE SET completed = excluded.completed
                    """,
                    (name, cat, day_str, done),
                )
                inserted += 1

    return {"status": "seeded", "rows_upserted": inserted, "state": get_tracking_data()}
