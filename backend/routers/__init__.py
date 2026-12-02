"""API Router modules for PyBI Studio."""
from __future__ import annotations

import re
from urllib.parse import quote


def attachment_header(filename: str) -> dict[str, str]:
    """Content-Disposition header that works for non-ASCII names such as 'données.csv'."""
    ascii_name = re.sub(r"[^A-Za-z0-9._-]+", "_", filename.encode("ascii", "ignore").decode()) or "download"
    return {"Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(filename)}"}
