import { useEffect, useState } from "react";
import Claw from "./Claw";
import type { BenchRow } from "./types";

const W = 800;
const H = 220;

export default function Bench() {
  const [scenarios, setScenarios] = useState<Record<string, string>>({});
  const [scenario, setScenario] = useState("jam");
  const [speed, setSpeed] = useState(1.2);
  const [accel, setAccel] = useState(4);
  const [trace, setTrace] = useState<BenchRow[]>([]);
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/scenarios").then((r) => r.json()).then(setScenarios).catch(() => setError("The API is not reachable"));
  }, []);
  useEffect(() => {
    let stale = false;
    fetch(`/api/bench?scenario=${scenario}&speed=${speed}&accel=${accel}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((t) => !stale && (setTrace(t), setIndex(0), setError("")))
      .catch(() => !stale && setError("The bench test did not run"));
    return () => { stale = true; };
  }, [scenario, speed, accel, run]);
  useEffect(() => {
    if (!trace.length) return;
    const timer = window.setInterval(() => setIndex((i) => Math.min(trace.length - 1, i + 1)), 20);
    return () => window.clearInterval(timer);
  }, [trace]);

  const row = trace[index];
  const x = (i: number) => (i / Math.max(1, trace.length - 1)) * W;
  const y = (v: number) => H - 14 - v * (H - 28);
  const line = (key: "target" | "command" | "jaw") => trace.slice(0, index + 1).map((r, i) => `${x(i)},${y(r[key])}`).join(" ");
  const refused = trace.slice(0, index + 1).some((r) => r.refused);

  return (
    <section className="bench">
      <header>
        <h2>Bench test</h2>
        <p>Runs the same C++ controller that the ROS 2 node runs. Break it and watch what it does.</p>
      </header>
      <div className="tests">
        {Object.entries(scenarios).map(([id, label]) => (
          <button key={id} className={scenario === id ? "on" : ""} onClick={() => { setScenario(id); setRun((n) => n + 1); }}>{label}</button>
        ))}
      </div>
      {row && (
        <div className="rig">
          <div>
            <p className={`state ${row.state}`}>{row.state}</p>
            <p className="why">{row.fault || (refused && row.state === "HOLDING" ? "Release refused: too high" : " ")}</p>
            <Claw jaw={row.jaw} state={row.state} object={scenario !== "empty" && !(scenario === "slip" && row.t >= 2.2)} />
          </div>
          <figure>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Servo target, command and measured position over time">
              {[0, 0.5, 1].map((v) => <line key={v} className="grid" x1="0" x2={W} y1={y(v)} y2={y(v)} />)}
              <polyline className="target" points={line("target")} />
              <polyline className="command" points={line("command")} />
              <polyline className="jaw" points={line("jaw")} />
            </svg>
            <figcaption><span className="target">Asked for</span><span className="command">Smoothed command</span><span className="jaw">Jaw position</span></figcaption>
            <label>Max speed <output>{speed.toFixed(1)}</output><input type="range" min={0.3} max={4} step={0.1} value={speed} onChange={(e) => setSpeed(+e.target.value)} /></label>
            <label>Max acceleration <output>{accel}</output><input type="range" min={1} max={30} step={1} value={accel} onChange={(e) => setAccel(+e.target.value)} /></label>
            <button onClick={() => setRun((n) => n + 1)}>Run again</button>
          </figure>
        </div>
      )}
      {error && <p className="why">{error}</p>}
    </section>
  );
}
