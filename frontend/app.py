"""Host the PayCurve React bundle and forward its typed actions to FastAPI."""

import os
from pathlib import Path

import httpx
import streamlit as st
import streamlit.components.v1 as components
from streamlit.errors import StreamlitSecretNotFoundError

BUNDLE = Path(__file__).resolve().parent / "dist"
GET_ACTIONS = {"analytics": "/analytics", "roles": "/roles"}
POST_ACTIONS = {"predict": "/predict", "growth": "/career-scenarios"}


def api_url():
    if "API_BASE_URL" in os.environ:
        return os.environ["API_BASE_URL"].strip()
    try:
        return str(st.secrets.get("API_BASE_URL", "")).strip()
    except StreamlitSecretNotFoundError:
        return ""


def detail(response):
    try:
        message = response.json().get("detail")
    except (ValueError, AttributeError):
        message = None
    if isinstance(message, list):
        return " ".join(f"{item['field'].replace('_', ' ')}: {item['message']}" for item in message)
    return message if isinstance(message, str) else "The backend could not complete this request."


def request_api(action, payload, base_url):
    with httpx.Client(base_url=base_url, timeout=httpx.Timeout(65, connect=8)) as api:
        def fetch(method, endpoint, **kwargs):
            response = api.request(method, endpoint, **kwargs)
            response.raise_for_status()
            return response.json()

        if action == "bootstrap":
            fetch("GET", "/health")
            return {
                "model": fetch("GET", "/model-info"),
                "summary": fetch("GET", "/dataset-summary"),
                "analytics": fetch("GET", "/analytics"),
            }
        if action in GET_ACTIONS:
            return fetch("GET", GET_ACTIONS[action], params=payload)
        return fetch("POST", POST_ACTIONS[action], json=payload)


def respond(action):
    request_id = action["id"]
    name = action.get("action")
    payload = action.get("payload", {})
    if not isinstance(name, str) or not isinstance(payload, dict) or (
        name != "bootstrap" and name not in GET_ACTIONS and name not in POST_ACTIONS
    ):
        return {"id": request_id, "error": "Unknown PayCurve action.", "unavailable": False}
    url = api_url()
    if not url:
        return {"id": request_id, "error": "Set API_BASE_URL to connect PayCurve.", "unavailable": True}
    try:
        return {"id": request_id, "data": request_api(name, payload, url)}
    except httpx.HTTPStatusError as error:
        status = error.response.status_code
        return {
            "id": request_id,
            "error": detail(error.response),
            "unavailable": status in (502, 503, 504) or name == "bootstrap",
        }
    except (httpx.RequestError, httpx.InvalidURL, ValueError):
        return {"id": request_id, "error": "PayCurve could not reach the backend.", "unavailable": True}


st.set_page_config(
    page_title="PayCurve | Salary Intelligence",
    page_icon=BUNDLE / "favicon.svg",
    layout="wide",
    initial_sidebar_state="collapsed",
)

if not (BUNDLE / "index.html").is_file():
    st.error("The PayCurve React bundle is missing. Build it from the ui ux directory.")
    st.stop()

st.html("""
<style>
  [data-testid="stHeader"], [data-testid="stToolbar"], [data-testid="stDecoration"] { display: none; }
  [data-testid="stMainBlockContainer"] { padding: 0; max-width: none; }
  section[data-testid="stMain"] { overflow: hidden; }
  [data-testid="stMainBlockContainer"] [data-testid="stVerticalBlock"] { gap: 0; }
  .st-key-paycurve { min-width: 0; min-height: 0; background: #f7f9fc; }
  .st-key-paycurve iframe {
    display: block; width: 100%; height: 100vh !important;
    height: 100dvh !important; border: 0; background: #f7f9fc;
  }
</style>
""")

paycurve = components.declare_component("paycurve_ui", path=str(BUNDLE))
action = paycurve(response=st.session_state.get("paycurve_response"), key="paycurve", default=None)
if isinstance(action, dict) and isinstance(action.get("id"), str):
    previous = st.session_state.get("paycurve_response")
    if previous is None or previous["id"] != action["id"]:
        st.session_state["paycurve_response"] = respond(action)
        st.rerun()
