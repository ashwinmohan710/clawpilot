"""Serves the recorded flight and runs bench tests on the claw controller."""

import json
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles

from clawpilot.controller import SCENARIOS, bench

ROOT = Path(__file__).resolve().parents[1]
RECORDING = Path(os.environ.get("RECORDING", ROOT / "recordings" / "flight.json"))
STATIC = Path(os.environ.get("STATIC_DIR", ROOT / "dashboard" / "dist"))

app = FastAPI(title="ClawPilot")


@app.get("/api/flight")
def flight() -> dict:
    if not RECORDING.exists():
        raise HTTPException(404, "no flight recorded yet")
    return json.loads(RECORDING.read_text())


@app.get("/api/scenarios")
def scenarios() -> dict[str, str]:
    return SCENARIOS


@app.get("/api/bench")
def run_bench(
    scenario: str = "normal",
    speed: float = Query(default=1.2, ge=0.3, le=4.0),
    accel: float = Query(default=4.0, ge=1.0, le=30.0),
) -> list[dict]:
    if scenario not in SCENARIOS:
        raise HTTPException(404, "unknown scenario")
    return bench(scenario, speed, accel)


if STATIC.is_dir():
    app.mount("/", StaticFiles(directory=STATIC, html=True), name="dashboard")
