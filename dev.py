#!/usr/bin/env python3
"""Unified development and single-port production launcher for PyBI Studio 3.0."""
from __future__ import annotations

import argparse
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT_DIR / "frontend"
DIST_INDEX = FRONTEND_DIR / "dist" / "index.html"
# Localhost only: the API has no authentication, so never expose it to the network.
HOST = "127.0.0.1"


def ensure_frontend(need_build: bool) -> None:
    """On a fresh clone, install the frontend packages (and build them if needed)."""
    if not (FRONTEND_DIR / "node_modules").exists():
        print("First run: installing frontend packages (npm install)...")
        subprocess.run(["npm", "install"], cwd=str(FRONTEND_DIR), check=True)
    if need_build and not DIST_INDEX.exists():
        print("Building the frontend (npm run build)...")
        subprocess.run(["npm", "run", "build"], cwd=str(FRONTEND_DIR), check=True)


def run_prod(port: int) -> None:
    print("=" * 60)
    print("  PyBI Studio 3.0 — Single-Port Production Server")
    print(f"  App & API : http://127.0.0.1:{port}")
    print(f"  API Docs  : http://127.0.0.1:{port}/docs")
    print("=" * 60)
    cmd = [sys.executable, "-m", "uvicorn", "backend.app:app", "--host", HOST, "--port", str(port)]
    subprocess.run(cmd, cwd=str(ROOT_DIR), check=True)


def run_dev(backend_port: int) -> None:
    print("=" * 60)
    print("  PyBI Studio 3.0 — Development Stack (Hot Reload)")
    print("=" * 60)

    backend_cmd = [
        sys.executable,
        "-m",
        "uvicorn",
        "backend.app:app",
        "--host",
        HOST,
        "--port",
        str(backend_port),
        "--reload",
    ]
    print(f"[1/2] Launching FastAPI backend on http://localhost:{backend_port}...")
    backend_proc = subprocess.Popen(backend_cmd, cwd=str(ROOT_DIR))

    frontend_cmd = ["npm", "run", "dev"]
    print("[2/2] Launching Vite React frontend on http://localhost:3000...")
    frontend_proc = subprocess.Popen(frontend_cmd, cwd=str(FRONTEND_DIR))

    print("\n" + "-" * 60)
    print("  Frontend UI : http://localhost:3000")
    print(f"  Backend API : http://localhost:{backend_port}/docs")
    print("-" * 60 + "\n")

    def shutdown(sig=None, frame=None):
        print("\nShutting down PyBI Studio...")
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()
        for proc in (frontend_proc, backend_proc):
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    try:
        while True:
            if backend_proc.poll() is not None:
                print(f"Backend exited with code {backend_proc.returncode}")
                shutdown()
            if frontend_proc.poll() is not None:
                print(f"Frontend exited with code {frontend_proc.returncode}")
                shutdown()
            time.sleep(0.5)
    except KeyboardInterrupt:
        shutdown()


def main() -> None:
    parser = argparse.ArgumentParser(description="Run PyBI Studio 3.0")
    parser.add_argument("--prod", action="store_true", help="Serve built frontend directly via FastAPI")
    parser.add_argument("--port", type=int, default=8000, help="Backend server port")
    args = parser.parse_args()

    if args.prod or (DIST_INDEX.exists() and not (FRONTEND_DIR / "node_modules").exists()):
        if not DIST_INDEX.exists():
            ensure_frontend(need_build=True)
        run_prod(args.port)
    else:
        ensure_frontend(need_build=False)
        run_dev(args.port)


if __name__ == "__main__":
    main()
