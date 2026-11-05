"""Tiny translation layer for the FR/EN toggle.

Every user-visible string lives in i18n/<lang>.json as a flat "key": "text" map.
Code never hard-codes UI text; it calls t("some.key") instead.

- translate(key, lang) is pure (no Streamlit) so it can be unit-tested.
- t(key) reads the current language from Streamlit's session state.
- A missing key falls back to English, then to the key itself, so a forgotten
  translation is visible on screen instead of crashing the app.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

SUPPORTED_LANGS: dict[str, str] = {"en": "English", "fr": "Français"}
DEFAULT_LANG = "en"
_DIR = Path(__file__).parent


@lru_cache(maxsize=None)
def load_catalog(lang: str) -> dict[str, str]:
    """Load (and cache) the JSON catalog for one language."""
    path = _DIR / f"{lang}.json"
    return json.loads(path.read_text(encoding="utf-8"))


def translate(key: str, lang: str = DEFAULT_LANG, **kwargs) -> str:
    """Return the text for `key` in `lang`, formatted with kwargs ({name} placeholders)."""
    if lang not in SUPPORTED_LANGS:
        lang = DEFAULT_LANG
    text = load_catalog(lang).get(key) or load_catalog(DEFAULT_LANG).get(key) or key
    return text.format(**kwargs) if kwargs else text


def current_lang() -> str:
    """Language selected in the sidebar (defaults to English outside Streamlit)."""
    try:
        import streamlit as st

        return st.session_state.get("lang", DEFAULT_LANG)
    except Exception:  # running in tests / plain Python
        return DEFAULT_LANG


def t(key: str, **kwargs) -> str:
    """Shortcut used everywhere in the UI: t("home.title")."""
    return translate(key, current_lang(), **kwargs)
