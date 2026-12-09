import json
import re
import os
import uuid
from pathlib import Path
from typing import List, Literal

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware
from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage

load_dotenv(Path(__file__).parent / ".env")

from digest import router as digest_router  # noqa: E402

SUPABASE_URL = re.sub(r"/(rest|auth)/v1/?$", "", os.environ["SUPABASE_URL"].rstrip("/"))
SUPABASE_KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

app = FastAPI()
api = APIRouter(prefix="/api")

SYSTEM = (
    "You are Penny, the friendly money assistant inside Pennywise, a personal finance app for students "
    "and young earners in India. Amounts are in Indian Rupees (₹). Use ONLY the user's financial snapshot "
    "provided for numbers; never invent figures. Be concise (under 180 words), warm and practical. "
    "If the snapshot has no records, say so and suggest adding transactions. Use short bullet points when listing tips. You are not a licensed financial advisor."
)


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: List[ChatTurn] = Field(default_factory=list, max_length=20)
    year: int = Field(ge=2000, le=2200)
    month: int = Field(ge=1, le=12)


async def supabase_user(authorization: str | None) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in to chat with Penny")
    async with httpx.AsyncClient(timeout=10) as client:
        res = await client.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={"apikey": SUPABASE_KEY, "Authorization": authorization},
        )
    if res.status_code != 200:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    return res.json()


def inr(paise: int) -> str:
    return f"₹{paise / 100:,.2f}"


async def rest(client: httpx.AsyncClient, auth: str, path: str) -> list:
    res = await client.get(f"{SUPABASE_URL}/rest/v1/{path}", headers={"apikey": SUPABASE_KEY, "Authorization": auth})
    if res.status_code != 200:
        raise HTTPException(502, "Could not read your financial records")
    return res.json()


async def financial_snapshot(auth: str, year: int, month: int) -> str:
    start = f"{year}-{month:02d}-01"
    nxt = f"{year + (month == 12)}-{(month % 12) + 1:02d}-01"
    async with httpx.AsyncClient(timeout=15) as client:
        txns = await rest(client, auth, f"transactions?select=type,amount_paise,category_id,occurred_on,description&occurred_on=gte.{start}&occurred_on=lt.{nxt}&order=occurred_on.desc")
        cats = await rest(client, auth, "categories?select=id,name")
        goals = await rest(client, auth, "savings_goals?select=title,target_amount_paise,saved_amount_paise,target_date")
        budgets = await rest(client, auth, f"budgets?select=category_id,amount_paise&year=eq.{year}&month=eq.{month}")
        profile = await rest(client, auth, "profiles?select=monthly_budget_paise,monthly_income_paise")
    names = {c["id"]: c["name"] for c in cats}
    income = sum(t["amount_paise"] for t in txns if t["type"] == "income")
    expense = sum(t["amount_paise"] for t in txns if t["type"] == "expense")
    by_cat: dict = {}
    for t in txns:
        if t["type"] == "expense":
            key = names.get(t["category_id"], "Uncategorised")
            by_cat[key] = by_cat.get(key, 0) + t["amount_paise"]
    top = sorted(by_cat.items(), key=lambda kv: -kv[1])[:8]
    overall = next((b["amount_paise"] for b in budgets if b["category_id"] is None), None)
    if overall is None and profile and profile[0].get("monthly_budget_paise"):
        overall = profile[0]["monthly_budget_paise"]
    cat_budgets = [f"{names.get(b['category_id'], '?')} {inr(b['amount_paise'])} (spent {inr(by_cat.get(names.get(b['category_id'], '?'), 0))})" for b in budgets if b["category_id"]]
    recent = [f"{t['occurred_on']} {t['type']} {inr(t['amount_paise'])} {names.get(t['category_id'], 'Uncategorised')} {t.get('description') or ''}".strip() for t in txns[:15]]
    goal_text = "; ".join(f"{g['title']} {inr(g['saved_amount_paise'])} of {inr(g['target_amount_paise'])}" for g in goals)
    rate = f"{(income - expense) / income * 100:.1f}%" if income else "n/a"
    return "\n".join([
        f"Month: {year}-{month:02d}. Transactions recorded: {len(txns)}",
        f"Income {inr(income)}, Expenses {inr(expense)}, Balance {inr(income - expense)}, Savings rate {rate}",
        f"Overall monthly budget: {inr(overall) if overall else 'not set'}",
        f"Category budgets: {'; '.join(cat_budgets) or 'none'}",
        f"Spending by category: {'; '.join(f'{k} {inr(v)}' for k, v in top) or 'none'}",
        f"Savings goals: {goal_text or 'none'}",
        f"Recent transactions: {' | '.join(recent) or 'none'}",
    ])


@api.get("/")
async def root():
    return {"status": "ok", "service": "pennywise-api"}


@api.post("/penny/chat")
async def penny_chat(body: ChatRequest, authorization: str | None = Header(default=None)):
    user = await supabase_user(authorization)
    context = await financial_snapshot(authorization, body.year, body.month)
    transcript = "\n".join(f"{t.role.upper()}: {t.content}" for t in body.history[-10:])
    prompt = (
        f"USER FINANCIAL SNAPSHOT:\n{context}\n\n"
        f"CONVERSATION SO FAR:\n{transcript or '(new conversation)'}\n\n"
        f"USER: {body.message}"
    )
    chat = LlmChat(api_key=LLM_KEY, session_id=f"{user['id']}-{uuid.uuid4()}", system_message=SYSTEM).with_model(
        "gemini", "gemini-3-flash-preview"
    )

    async def events():
        try:
            async for ev in chat.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
        except Exception:
            yield f"data: {json.dumps({'error': 'Penny is unavailable right now. Please try again.'})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )


app.include_router(api)
app.include_router(digest_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
