import pytest
from fastapi.testclient import TestClient

from clawpilot.controller import bench
from clawpilot.server import app


@pytest.mark.parametrize(
    ("scenario", "state", "fault"),
    [
        ("normal", "OPEN", ""),
        ("jam", "FAULT", "Servo jammed"),
        ("empty", "FAULT", "Nothing gripped"),
        ("slip", "FAULT", "Payload lost"),
        ("high", "HOLDING", ""),
    ],
)
def test_scenarios_end_as_expected(scenario, state, fault):
    last = bench(scenario, 1.2, 4.0)[-1]
    assert (last["state"], last["fault"]) == (state, fault)


@pytest.mark.parametrize("speed", [0.3, 1.2, 4.0])
@pytest.mark.parametrize("accel", [1.0, 4.0, 30.0])
def test_every_slider_setting_grips_and_releases(speed, accel):
    states = [row["state"] for row in bench("normal", speed, accel)]
    assert "HOLDING" in states and "FAULT" not in states


def test_api_rejects_bad_input():
    client = TestClient(app)
    assert client.get("/api/bench", params={"scenario": "nope"}).status_code == 404
    assert client.get("/api/bench", params={"speed": 99}).status_code == 422
