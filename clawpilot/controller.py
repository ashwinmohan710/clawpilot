"""Loads the C++ claw controller so the dashboard runs exactly the code that would fly."""

import ctypes
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIBRARY = ROOT / "build" / "libclaw_py.so"
SOURCES = [ROOT / "claw" / name for name in ("claw.cpp", "c_api.cpp", "claw.hpp")]


def _load() -> ctypes.CDLL:
    if not LIBRARY.exists() or LIBRARY.stat().st_mtime < max(p.stat().st_mtime for p in SOURCES):
        LIBRARY.parent.mkdir(exist_ok=True)
        compile_command = ["g++", "-std=c++17", "-O2", "-shared", "-fPIC", "-o", str(LIBRARY)]
        subprocess.run(compile_command + [str(p) for p in SOURCES[:2]], check=True)
    lib = ctypes.CDLL(str(LIBRARY))
    rig, num = ctypes.c_void_p, ctypes.c_double
    lib.rig_new.restype, lib.rig_new.argtypes = rig, [num, num, num]
    for name, extra in [("free", []), ("grip", []), ("release", [num]), ("reset", []), ("jam", [ctypes.c_int]),
                        ("object", [num]), ("step", [num])]:  # fmt: skip
        getattr(lib, f"rig_{name}").argtypes = [rig, *extra]
    for name, kind in [("command", num), ("target", num), ("position", num),
                       ("state", ctypes.c_char_p), ("fault", ctypes.c_char_p)]:  # fmt: skip
        function = getattr(lib, f"rig_{name}")
        function.restype, function.argtypes = kind, [rig]
    return lib


LIB = _load()

SCENARIOS = {
    "normal": "Grip, carry, release",
    "jam": "Servo jams while closing",
    "empty": "Nothing between the jaws",
    "slip": "Package slips out",
    "high": "Release requested too high",
}


def bench(scenario: str, max_speed: float, max_accel: float, dt: float = 0.02) -> list[dict]:
    """Runs one scripted bench test and returns the trace."""
    rig = LIB.rig_new(max_speed, max_accel, 2.0 if scenario == "empty" else 0.62)
    trace = []
    try:
        for step in range(int(6 / dt)):
            t = round(step * dt, 2)
            if step == round(0.3 / dt):
                LIB.rig_grip(rig)
            if scenario == "jam" and step == round(0.55 / dt):
                LIB.rig_jam(rig, 1)
            if scenario == "slip" and step == round(2.2 / dt):
                LIB.rig_object(rig, 2.0)
            refused = False
            if step == round(3.2 / dt):
                refused = not LIB.rig_release(rig, 3.0 if scenario == "high" else 0.5)
            LIB.rig_step(rig, dt)
            trace.append(
                {
                    "t": t,
                    "target": round(LIB.rig_target(rig), 3),
                    "command": round(LIB.rig_command(rig), 3),
                    "jaw": round(LIB.rig_position(rig), 3),
                    "state": LIB.rig_state(rig).decode(),
                    "fault": LIB.rig_fault(rig).decode(),
                    "refused": refused,
                }
            )
    finally:
        LIB.rig_free(rig)
    return trace
