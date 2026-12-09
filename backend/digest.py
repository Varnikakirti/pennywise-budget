import hmac
import json
import ipaddress
import logging
import os
import re
from datetime import date, datetime, timedelta
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Request

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("pennywise.digest")
router = APIRouter(prefix="/api/cron")

EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ["EMERGENT_EMAIL_KEY"]
EMAIL_FROM_NAME = os.environ["EMAIL_FROM_NAME"]
CRON_SECRET = os.environ["WEBHOOK_CRON_SECRET"]
DIGEST_TOKEN = os.environ["WEEKLY_DIGEST_TOKEN"]
APP_URL = os.environ["APP_URL"].rstrip("/")
SUPABASE_URL = re.sub(r"/(rest|auth)/v1/?$", "", os.environ["SUPABASE_URL"].rstrip("/"))
SUPABASE_KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
_seen_runs: set[str] = set()

# ---- Guardrail gate (from the managed email playbook) ----
_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} != real link host {real!r} (G3)")


async def send_email(*, to: str, subject: str, html: str) -> str | None:
    _assert_safe_email(subject, html)
    payload = {"to": [to], "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers={"X-Email-Key": EMAIL_KEY}, json=payload)
    if resp.status_code >= 400:
        try:
            body = resp.json()
        except ValueError:
            body = {}
        if body.get("code") in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
            logger.warning("Email paused: %s (%s): %s", body.get("code"), resp.status_code, body.get("message", ""))
        else:
            logger.error("Email send failed: %s %s", resp.status_code, body.get("code") or resp.text[:200])
        resp.raise_for_status()
    return resp.json().get("id")


# ---- Weekly digest ----
def inr(paise: int) -> str:
    return f"₹{paise / 100:,.2f}"


def last_week_start(today: date) -> date:
    return today - timedelta(days=today.weekday())


def goal_nudge(pct: int, left: int, target_date: str | None) -> str:
    if left <= 0:
        return "Goal reached — time to celebrate!"
    if target_date:
        weeks = (date.fromisoformat(target_date) - date.today()).days / 7
        if weeks >= 1:
            return f"Save about {inr(round(left / weeks))} a week to hit it on time."
    if pct >= 75:
        return f"So close — just {inr(left)} to go!"
    if pct >= 50:
        return "Over halfway there — keep it rolling!"
    if pct >= 25:
        return "Great momentum — every rupee counts."
    return "Every journey starts small — add a little this week!"


def render_goals(goals: list) -> str:
    if not goals:
        return ""
    items = ""
    for g in goals:
        pct = min(100, round(g["saved"] / g["target"] * 100)) if g["target"] else 0
        items += (
            f'<tr><td style="padding:8px 0;color:#24413f;font-size:14px"><strong>{escape(g["title"])}</strong> · '
            f'{inr(g["saved"])} of {inr(g["target"])} ({pct}%)<br>'
            f'<span style="color:#1f6f6b">{escape(goal_nudge(pct, g["target"] - g["saved"], g.get("target_date")))}</span></td></tr>'
        )
    return (
        '<h3 style="margin:24px 0 4px;color:#1f4a48;font-size:16px">Savings goals</h3>'
        f'<table role="presentation" width="100%" style="border-collapse:collapse">{items}</table>'
    )


def render_digest(row: dict, week_start: date) -> tuple[str, str]:
    week_end = week_start + timedelta(days=6)
    span = f"{week_start:%d %b} – {week_end:%d %b %Y}"
    name = escape((row.get("full_name") or "").split(" ")[0] or "there")
    budgets = list(row.get("budgets") or [])
    if not any(b["name"] == "Overall" for b in budgets) and row.get("default_budget_paise"):
        budgets.insert(0, {"name": "Overall", "budget": row["default_budget_paise"], "spent": row["month_expense_paise"]})
    rows = ""
    for b in budgets:
        pct = min(100, round(b["spent"] / b["budget"] * 100)) if b["budget"] else 0
        colour = "#c2410c" if b["spent"] > b["budget"] else "#e08a3c" if pct >= 75 else "#1f6f6b"
        rows += (
            f'<tr><td style="padding:8px 0;color:#24413f">{escape(b["name"])}</td>'
            f'<td style="padding:8px 0;text-align:right;color:{colour};font-weight:bold">{inr(b["spent"])} / {inr(b["budget"])} ({pct}%)</td></tr>'
        )
    budget_block = (
        f'<h3 style="margin:24px 0 4px;color:#1f4a48;font-size:16px">Budgets this month</h3>'
        f'<table role="presentation" width="100%" style="font-size:14px;border-collapse:collapse">{rows}</table>'
        if rows else '<p style="color:#5b6f6d;font-size:14px">You have no budgets set yet. Add one in Pennywise to track progress here.</p>'
    )
    goal_block = render_goals(row.get("goals") or [])
    top = (
        f'<p style="margin:12px 0 0;color:#24413f;font-size:14px">Top spending: <strong>{escape(row["top_category"])}</strong> ({inr(row["top_category_paise"])})</p>'
        if row.get("top_category") else ""
    )
    html = (
        '<table role="presentation" width="100%" style="background:#f6efe2;padding:24px 0;font-family:Arial,sans-serif">'
        '<tr><td align="center"><table role="presentation" width="560" style="background:#fffaf1;border-radius:16px;padding:28px;max-width:560px">'
        f'<tr><td><p style="margin:0;color:#1f6f6b;font-size:20px;font-weight:bold">Pennywise</p>'
        f'<p style="margin:16px 0 4px;color:#24413f;font-size:16px">Hi {name}, here is your week ({span}):</p>'
        '<table role="presentation" width="100%" style="margin-top:12px;font-size:14px"><tr>'
        f'<td style="background:#dff2ea;border-radius:12px;padding:12px"><div style="color:#5b6f6d">Spent</div><div style="font-size:20px;font-weight:bold;color:#c2410c">{inr(row["expense_paise"])}</div></td>'
        '<td width="8"></td>'
        f'<td style="background:#dff2ea;border-radius:12px;padding:12px"><div style="color:#5b6f6d">Earned</div><div style="font-size:20px;font-weight:bold;color:#1f6f6b">{inr(row["income_paise"])}</div></td>'
        '</tr></table>'
        f'<p style="margin:12px 0 0;color:#5b6f6d;font-size:13px">{row["txn_count"]} transaction{"s" if row["txn_count"] != 1 else ""} recorded this week.</p>'
        f'{top}{budget_block}{goal_block}'
        f'<p style="margin:24px 0 0"><a href="{APP_URL}/reports" style="background:#1f6f6b;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-size:14px">Open my report</a></p>'
        '<p style="margin:24px 0 0;color:#8a9795;font-size:12px">Sent by Pennywise because Monthly report emails are on in Settings. '
        'We never ask for your password or card details by email.</p>'
        '</td></tr></table></td></tr></table>'
    )
    return f"Your Pennywise week: {inr(row['expense_paise'])} spent", html


async def _rpc(client: httpx.AsyncClient, fn: str, body: dict) -> httpx.Response:
    return await client.post(
        f"{SUPABASE_URL}/rest/v1/rpc/{fn}",
        headers={"apikey": SUPABASE_KEY, "Content-Type": "application/json"},
        json=body,
    )


async def run_weekly_digest(week_start: date) -> dict:
    sent = failed = 0
    async with httpx.AsyncClient(timeout=30) as client:
        res = await _rpc(client, "claim_weekly_digests", {"p_token": DIGEST_TOKEN, "p_week_start": week_start.isoformat()})
        if res.status_code != 200:
            logger.error("Weekly digest claim failed: %s %s", res.status_code, res.text[:200])
            return {"sent": 0, "failed": 0, "error": res.status_code}
        for row in res.json():
            try:
                subject, html = render_digest(row, week_start)
                await send_email(to=row["email"], subject=subject, html=html)
                sent += 1
            except Exception as exc:
                failed += 1
                logger.error("Weekly digest send failed for a user: %s", type(exc).__name__)
                await _rpc(client, "release_weekly_digest", {"p_token": DIGEST_TOKEN, "p_week_start": week_start.isoformat(), "p_user": row["user_id"]})
    logger.info("Weekly digest %s: sent=%s failed=%s", week_start, sent, failed)
    return {"sent": sent, "failed": failed}


@router.post("/weekly-digest", status_code=202)
async def weekly_digest_cron(request: Request, background: BackgroundTasks, authorization: str | None = Header(default=None),
                             x_webhook_id: str | None = Header(default=None)):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    token = authorization[7:] if authorization and authorization.startswith("Bearer ") else ""
    if not token or not hmac.compare_digest(token, CRON_SECRET):
        raise HTTPException(401, "Unauthorized")
    raw = await request.body()
    try:
        envelope = json.loads(raw) if raw.strip() else {}
    except ValueError:
        raise HTTPException(400, "Invalid body")
    if not isinstance(envelope, dict):
        raise HTTPException(400, "Invalid body")
    run_id = x_webhook_id or envelope.get("run_id") or ""
    if run_id and run_id in _seen_runs:
        return {"status": "duplicate"}
    if run_id:
        _seen_runs.add(run_id)
    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    background.add_task(run_weekly_digest, last_week_start(today))
    return {"status": "accepted"}
