#!/usr/bin/env bash
# Runs inside the ros:jazzy container: builds the claw node, starts it, then flies the mission.
set -eo pipefail
apt-get update -qq && apt-get install -y -qq python3-pip python3-colcon-common-extensions >/dev/null
pip install -q --break-system-packages mavsdk-grpc==3.17.4
source /opt/ros/jazzy/setup.bash
mkdir -p /tmp/ws && cd /tmp/ws
colcon build --base-paths /ws/ros --event-handlers console_cohesion+
source install/setup.bash
ros2 run claw_node claw_node &
NODE=$!
trap 'kill $NODE 2>/dev/null' EXIT
python3 /ws/mission/fly.py /ws/recordings/flight.json
