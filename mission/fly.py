"""Flies a pick-up and drop-off in PX4 SITL over MAVLink while the claw runs as a ROS 2 node.

python3 fly.py recordings/flight.json
"""

import asyncio
import json
import math
import os
import sys
import threading
import traceback

import rclpy
from mavsdk_grpc import System
from mavsdk_grpc.offboard import PositionNedYaw
from std_msgs.msg import Float32, String

CRUISE = 3.0  # metres
PICK_HEIGHT = 0.6
PICKUP, DROP = (0.0, 0.0), (9.0, 6.0)  # north, east


class Recorder:
    def __init__(self) -> None:
        rclpy.init()
        self.node = rclpy.create_node("mission")
        self.claw: dict = {}
        self.position = (0.0, 0.0, 0.0)
        self.attitude = (0.0, 0.0, 0.0)
        self.phase = "preflight"
        self.samples: list[dict] = []
        self.events: list[dict] = []
        self.command = self.node.create_publisher(String, "/claw/command", 10)
        self.altitude = self.node.create_publisher(Float32, "/claw/altitude", 10)
        self.node.create_subscription(String, "/claw/state", lambda m: setattr(self, "claw", json.loads(m.data)), 10)
        threading.Thread(target=rclpy.spin, args=(self.node,), daemon=True).start()
        self.start = 0.0

    def now(self) -> float:
        return round(asyncio.get_running_loop().time() - self.start, 2)

    def send(self, command: str) -> None:
        self.command.publish(String(data=command))

    def log(self, text: str) -> None:
        self.events.append({"t": self.now(), "text": text})
        print(self.now(), text, flush=True)

    async def run(self) -> None:
        self.start = asyncio.get_running_loop().time()
        while True:
            north, east, down = self.position
            self.altitude.publish(Float32(data=float(-down)))
            if self.claw:
                roll, pitch, yaw = self.attitude
                self.samples.append(
                    {"t": self.now(), "phase": self.phase, "n": north, "e": east, "alt": round(-down, 3),
                     "roll": roll, "pitch": pitch, "yaw": yaw, **self.claw}
                )  # fmt: skip
            await asyncio.sleep(0.1)


async def follow_position(drone: System, rec: Recorder) -> None:
    async for p in drone.telemetry.position_velocity_ned():
        rec.position = tuple(round(v, 3) for v in (p.position.north_m, p.position.east_m, p.position.down_m))


async def follow_attitude(drone: System, rec: Recorder) -> None:
    async for a in drone.telemetry.attitude_euler():
        rec.attitude = tuple(round(v, 2) for v in (a.roll_deg, a.pitch_deg, a.yaw_deg))


async def go(drone: System, rec: Recorder, phase: str, north: float, east: float, altitude: float) -> None:
    rec.phase = phase
    rec.log(phase)
    await drone.offboard.set_position_ned(PositionNedYaw(north, east, -altitude, 0.0))
    # Shared CI runners simulate slower than real time, so allow a generous 90 s per leg.
    for _ in range(900):
        n, e, d = rec.position
        if math.dist((n, e, -d), (north, east, altitude)) < 0.25:
            await asyncio.sleep(1.0)
            return
        await asyncio.sleep(0.1)
    raise TimeoutError(f"did not reach the waypoint while: {phase}, at {rec.position}")


async def expect(rec: Recorder, state: str, what: str) -> None:
    for _ in range(50):
        if rec.claw.get("state") == state:
            rec.log(what)
            return
        await asyncio.sleep(0.1)
    raise TimeoutError(f"claw never reached {state}: {rec.claw}")


async def mission(path: str) -> None:
    rec = Recorder()
    drone = System()
    await drone.connect(system_address="udpin://0.0.0.0:14540")
    async for health in drone.telemetry.health():
        if health.is_local_position_ok and health.is_home_position_ok and health.is_armable:
            break
    tasks = [asyncio.create_task(t) for t in (follow_position(drone, rec), follow_attitude(drone, rec), rec.run())]
    await asyncio.sleep(1)

    await drone.action.set_takeoff_altitude(CRUISE)
    await drone.action.arm()
    rec.phase = "takeoff"
    rec.log("armed, taking off")
    await drone.action.takeoff()
    await asyncio.sleep(8)
    await drone.offboard.set_position_ned(PositionNedYaw(0.0, 0.0, -CRUISE, 0.0))
    await drone.offboard.start()

    await go(drone, rec, "descending to the package", *PICKUP, PICK_HEIGHT)
    rec.send("grip")
    await expect(rec, "HOLDING", "package gripped")
    await go(drone, rec, "lifting", *PICKUP, CRUISE)
    rec.send("release")  # deliberately too high: the interlock must refuse this
    await asyncio.sleep(1)
    if rec.claw.get("state") != "HOLDING":
        raise AssertionError("release was allowed at cruise height")
    rec.log("release refused at cruise height")
    await go(drone, rec, "carrying to the drop point", *DROP, CRUISE)
    await go(drone, rec, "descending to drop", *DROP, PICK_HEIGHT)
    rec.send("release")
    await expect(rec, "OPEN", "package released")
    await go(drone, rec, "climbing out", *DROP, CRUISE)
    await go(drone, rec, "returning", 0.0, 0.0, CRUISE)
    rec.phase = "landing"
    rec.log("landing")
    await drone.offboard.stop()
    await drone.action.land()
    async for in_air in drone.telemetry.in_air():
        if not in_air:
            break
    rec.log("landed")
    for task in tasks:
        task.cancel()
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w") as out:
        json.dump({"source": "PX4 SITL with Gazebo", "pickup": PICKUP, "drop": DROP,
                   "events": rec.events, "samples": rec.samples}, out, separators=(",", ":"))  # fmt: skip
    print("saved", len(rec.samples), "samples")


if __name__ == "__main__":
    code = 0
    try:
        asyncio.run(asyncio.wait_for(mission(sys.argv[1]), 420))
    except BaseException:
        traceback.print_exc()
        code = 1
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(code)  # the ROS spin thread and MAVSDK server would otherwise keep the process alive
