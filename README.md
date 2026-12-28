# ClawPilot

A payload claw for a small drone: a C++ controller that closes, holds and releases safely, a ROS 2
node around it, and a pick-up and drop-off flight run in PX4 simulation.

![Replay of the simulated flight](docs/flight.png)

## What the controller does

- Moves the servo with speed and acceleration limits
- Detects first contact from position feedback and holds with a small squeeze
- Stops and reports a fault on a jam, an empty grip or a slipped payload
- Refuses to release above 1 m

It has no I/O or heap use, so the same source builds into the ROS 2 node, the unit tests and the
bench test on the web page.

## The flight

The CI workflow starts PX4 SITL with Gazebo, builds the node in a ROS 2 Jazzy container, and flies
`mission/fly.py` over MAVLink: take off, grip, try a release at cruise height (refused), carry,
descend, release, return and land. The flight is recorded to `recordings/flight.json`, which the
dashboard replays.

This is simulation only. The jaws and the package are modelled in software, Gazebo does not feel
their weight, and nothing here has been tested on a physical drone.

## Stack

C++17, ROS 2, PX4, MAVLink (MAVSDK), Python, FastAPI, React, TypeScript, three.js.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
(cd dashboard && npm ci && npm run build)
uvicorn clawpilot.server:app --port 8095    # needs g++ for the bench test
```

Open http://localhost:8095.

## Test

```bash
cmake -S claw -B build && cmake --build build && ctest --test-dir build
pip install -r requirements-dev.txt && pytest
```
