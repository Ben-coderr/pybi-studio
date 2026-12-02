"""Verify EN/FR translation parity in frontend/src/lib/i18n.ts."""
from pathlib import Path
import re


def _extract_lang_keys(ts_text: str, lang: str) -> set[str]:
    """Extract all nested dotted keys under `<lang>: { ... }` from i18n.ts."""
    lines = ts_text.splitlines()
    start_idx = None
    for idx, line in enumerate(lines):
        if re.match(rf"^\s*{lang}:\s*\{{", line):
            start_idx = idx
            break
    assert start_idx is not None, f"Missing language block '{lang}' in i18n.ts"

    keys: set[str] = set()
    stack: list[str] = []
    depth = 0

    for line in lines[start_idx:]:
        stripped = line.strip()
        if not stripped or stripped.startswith("//"):
            continue

        # Capture object opening keys like `nav: {` (excluding root `en: {` or `fr: {`)
        obj_match = re.match(r"^([A-Za-z0-9_]+):\s*\{$", stripped)
        if obj_match:
            key = obj_match.group(1)
            if depth > 0:
                stack.append(key)
            depth += 1
            continue

        # Capture leaf key: string value on same line or next line
        leaf_match = re.match(r"^([A-Za-z0-9_]+):\s*(?:\".*\"|$)", stripped)
        if leaf_match and depth >= 2:
            keys.add(".".join([*stack, leaf_match.group(1)]))

        opens = stripped.count("{")
        closes = stripped.count("}")
        depth += opens - closes
        for _ in range(max(0, closes - opens)):
            if stack:
                stack.pop()
        if depth <= 0:
            break

    return keys


def test_frontend_i18n_en_fr_key_parity():
    i18n_path = Path(__file__).resolve().parent.parent / "frontend" / "src" / "lib" / "i18n.ts"
    text = i18n_path.read_text(encoding="utf-8")

    en_keys = _extract_lang_keys(text, "en")
    fr_keys = _extract_lang_keys(text, "fr")

    assert len(en_keys) >= 70
    assert en_keys == fr_keys, (
        f"Mismatched i18n keys: missing in FR={sorted(en_keys - fr_keys)}, "
        f"missing in EN={sorted(fr_keys - en_keys)}"
    )
