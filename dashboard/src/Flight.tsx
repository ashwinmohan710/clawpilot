import { useEffect, useRef, useState } from "react";
import Claw from "./Claw";
import { createScene } from "./scene";
import type { Flight as Recording } from "./types";

export default function Flight({ flight }: { flight: Recording }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState(2);
  const [follow, setFollow] = useState(false);
  const last = flight.samples.length - 1;
  const duration = flight.samples[last].t || 1;

  useEffect(() => {
    scene.current = createScene(canvas.current!, flight);
    return () => scene.current?.dispose();
  }, [flight]);
  useEffect(() => scene.current?.show(index), [index]);
  useEffect(() => scene.current?.follow(follow), [follow]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setIndex((i) => (i >= last ? 0 : i + 1)), 100 / rate);
    return () => window.clearInterval(timer);
  }, [playing, rate, last]);

  const s = flight.samples[index];
  const jump = (t: number) => {
    setPlaying(false);
    const found = flight.samples.findIndex((x) => x.t >= t);
    setIndex(found < 0 ? last : found);
  };

  return (
    <div className="flight">
      <div className="view">
        <canvas ref={canvas} aria-label="3D replay of the flight" />
        <div className="hud">
          <span>{s.phase}</span>
          <dl>
            <div><dt>Height</dt><dd>{Math.max(0, s.alt).toFixed(1)} m</dd></div>
            <div><dt>North</dt><dd>{s.n.toFixed(1)} m</dd></div>
            <div><dt>East</dt><dd>{s.e.toFixed(1)} m</dd></div>
          </dl>
        </div>
        <button className="follow" aria-pressed={follow} onClick={() => setFollow(!follow)}>{follow ? "Wide view" : "Follow drone"}</button>
      </div>
      <aside>
        <p className={`state ${s.state}`}>{s.state}</p>
        <Claw jaw={s.jaw} state={s.state} object={s.state === "HOLDING" || (Math.hypot(s.n - flight.pickup[0], s.e - flight.pickup[1]) < 0.5 && s.alt < 1)} />
        <ol>
          {flight.events.map((e, i) => (
            <li key={i}>
              <button className={s.t >= e.t ? "done" : ""} onClick={() => jump(e.t)}><time>{e.t.toFixed(0)}s</time>{e.text}</button>
            </li>
          ))}
        </ol>
      </aside>
      <div className="scrub">
        <button onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>
        <div className="track">
          <input type="range" min={0} max={last} value={index} aria-label="Flight time" onChange={(e) => { setPlaying(false); setIndex(+e.target.value); }} />
          {flight.events.map((e, i) => <i key={i} style={{ left: `${(e.t / duration) * 100}%` }} title={e.text} />)}
        </div>
        <time>{s.t.toFixed(1)} s</time>
        <select value={rate} aria-label="Playback speed" onChange={(e) => setRate(+e.target.value)}>
          {[1, 2, 4].map((r) => <option key={r} value={r}>{r}x</option>)}
        </select>
      </div>
    </div>
  );
}
