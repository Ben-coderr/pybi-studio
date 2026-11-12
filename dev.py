#!/usr/bin/env python3
"""Unified development server runner for PyBI Studio 2.0 Web Stack.

Spawns:
  - FastAPI backend on http://localhost:8000
  - Vite + React frontend on http://localhost:3000
Handles clean termination of both child processes on SIGINT / Ctrl+C.
"""
from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT_DIR / "frontend"


def main():
    print("=" * 60)
    print("  PyBI Studio 2.0 — Starting Modern Web Architecture")
    print("=" * 60)

    # 1. Start FastAPI backend
    python_bin = sys.executable
    backend_cmd = [
        python_bin,
        "-m",
        "uvicorn",
        "backend.app:app",
        "--host",
        "0.0.0.0",
        "--port",
        "8000",
        "--reload",
    ]

    print("[1/2] Launching FastAPI backend on http://localhost:8000...")
    backend_proc = subprocess.Popen(
        backend_cmd,
        cwd=str(ROOT_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )

    # 2. Start Vite frontend
    frontend_cmd = ["npm", "run", "dev"]
    print("[2/2] Launching Vite React frontend on http://localhost:3000...")
    frontend_proc = subprocess.Popen(
        frontend_cmd,
        cwd=str(FRONTEND_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )

    print("\n" + "-" * 60)
    print("  Application URLs:")
    print("  Frontend UI : http://localhost:3000")
    print("  Backend API : http://localhost:8000/docs")
    print("-" * 60 + "\n")
    print("Press Ctrl+C to terminate both servers.\n")

    def signal_handler(sig, frame):
        print("\nShutting down PyBI Studio...")
        frontend_proc.terminate()
        backend_proc.terminate()
        try:
            frontend_proc.wait(timeout=3)
            backend_proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            frontend_proc.kill()
            backend_proc.kill()
        print("Done.")
        sys.exit(0)

    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)

    try:
        while True:
            # Check if either process died unexpectedly
            if backend_proc.poll() is not None:
                print(f"Backend exited unexpectedly with code {backend_proc.returncode}")
                signal_handler(None, None)
            if frontend_proc.poll() is not None:
                print(f"Frontend exited unexpectedly with code {frontend_proc.returncode}")
                signal_handler(None, None)
            time.sleep(0.5)
    except KeyboardInterrupt:
        signal_handler(None, None)


if __name__ == "__main__":
    main()
