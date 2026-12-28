import { useEffect, useState } from "react";
import Bench from "./Bench";
import Flight from "./Flight";
import type { Flight as Recording } from "./types";

export default function App() {
  const [flight, setFlight] = useState<Recording>();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    fetch("/api/flight")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setFlight)
      .catch(() => setMissing(true));
  }, []);

  return (
    <>
      <header className="top">
        <h1>Claw<em>Pilot</em></h1>
        <p>A drone picks up a package and drops it off, flown by PX4 in simulation with a C++ claw controller</p>
      </header>
      <main>
        {flight ? <Flight flight={flight} /> : <p className="empty">{missing ? "No flight recording yet. The CI flight job creates one." : "Loading the flight"}</p>}
        <Bench />
      </main>
    </>
  );
}
