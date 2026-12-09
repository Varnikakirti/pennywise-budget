# Pennywise backend regression: health, Penny AI chat (auth + streaming), weekly-digest cron auth
import os
import json
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
SUPA_URL = os.environ["VITE_SUPABASE_URL"].replace("/rest/v1/", "").rstrip("/")
SUPA_KEY = os.environ["VITE_SUPABASE_PUBLISHABLE_KEY"]
CRON = os.environ["WEBHOOK_CRON_SECRET"]
# Throwaway user created by testing agent (iteration_2) with known data: income 1000, expense 125 (Dec 2026)
TEST_EMAIL = "pennywise.qa.e2+t16107@gmail.com"
TEST_PW = "PennyTest#2026"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{SUPA_URL}/auth/v1/token?grant_type=password",
                      headers={"apikey": SUPA_KEY}, json={"email": TEST_EMAIL, "password": TEST_PW}, timeout=15)
    if r.status_code != 200:
        pytest.skip(f"Supabase login failed: {r.status_code}")
    return r.json()["access_token"]


# Health
def test_health():
    r = requests.get(f"{BASE_URL}/api/", timeout=10)
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


# Supabase login for the QA account (customer case: login must work)
def test_qa_e1_login():
    r = requests.post(f"{SUPA_URL}/auth/v1/token?grant_type=password", headers={"apikey": SUPA_KEY},
                      json={"email": "pennywise.qa.e1@gmail.com", "password": "PennyTest#2026"}, timeout=15)
    assert r.status_code == 200
    assert r.json()["user"]["email"] == "pennywise.qa.e1@gmail.com"


# Penny chat auth
def test_penny_requires_auth():
    r = requests.post(f"{BASE_URL}/api/penny/chat", json={"message": "hi", "year": 2026, "month": 12}, timeout=15)
    assert r.status_code == 401


def test_penny_invalid_token():
    r = requests.post(f"{BASE_URL}/api/penny/chat", headers={"Authorization": "Bearer bogus"},
                      json={"message": "hi", "year": 2026, "month": 12}, timeout=15)
    assert r.status_code == 401


def test_penny_validation():
    r = requests.post(f"{BASE_URL}/api/penny/chat", json={"message": "", "year": 2026, "month": 13}, timeout=15)
    assert r.status_code == 422


# Penny chat streaming with real numbers
def test_penny_stream_real_numbers(token):
    r = requests.post(f"{BASE_URL}/api/penny/chat", headers={"Authorization": f"Bearer {token}"},
                      json={"message": "What were my total income and expenses this month? Reply with just numbers.",
                            "year": 2026, "month": 12}, stream=True, timeout=90)
    assert r.status_code == 200
    text, done = "", False
    for line in r.iter_lines(decode_unicode=True):
        if not line or not line.startswith("data: "):
            continue
        payload = line[6:]
        if payload == "[DONE]":
            done = True
            break
        obj = json.loads(payload)
        assert "error" not in obj, obj
        text += obj.get("delta", "")
    assert done
    assert "1,000" in text and "125" in text, text


# Weekly digest cron
def test_cron_no_bearer():
    assert requests.post(f"{BASE_URL}/api/cron/weekly-digest", json={}, timeout=10).status_code == 401


def test_cron_wrong_bearer():
    r = requests.post(f"{BASE_URL}/api/cron/weekly-digest", headers={"Authorization": "Bearer nope"}, json={}, timeout=10)
    assert r.status_code == 401


# NOTE: a valid-bearer call (202) triggers real emails to opted-in users, so it is verified manually, not here.


def test_cron_non_object_body_should_be_400():
    # Non-object JSON must be rejected before any digest work is queued (currently 500 AttributeError)
    r = requests.post(f"{BASE_URL}/api/cron/weekly-digest", headers={"Authorization": f"Bearer {CRON}"}, json=[1], timeout=10)
    assert r.status_code == 400
