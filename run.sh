#!/bin/bash
# PyBI Studio 3.0 Unified Launcher
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cd "$DIR"

VENV_PYTHON="/Users/mac/.venvs/pybi-studio/bin/python"
if [ -x "$VENV_PYTHON" ]; then
    PYTHON_CMD="$VENV_PYTHON"
else
    PYTHON_CMD="python3"
fi

exec "$PYTHON_CMD" dev.py "$@"
