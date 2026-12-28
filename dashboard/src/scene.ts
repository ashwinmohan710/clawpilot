import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Flight, Sample } from "./types";

const INK = 0x1d2733;
const RED = 0xe2442f;

const mesh = (geometry: THREE.BufferGeometry, color: number) => {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  m.castShadow = true;
  return m;
};

function drone() {
  const body = new THREE.Group();
  body.add(mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), INK));
  const rotors: THREE.Object3D[] = [];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const arm = mesh(new THREE.BoxGeometry(0.72, 0.05, 0.07), INK);
    arm.position.set(x * 0.25, 0, z * 0.25);
    arm.rotation.y = x * z > 0 ? -Math.PI / 4 : Math.PI / 4;
    const rotor = new THREE.Group();
    rotor.add(mesh(new THREE.BoxGeometry(0.52, 0.012, 0.05), z < 0 ? RED : 0x8a949e));
    rotor.position.set(x * 0.5, 0.09, z * 0.5);
    body.add(arm, rotor);
    rotors.push(rotor);
  }
  const jaws = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.1, -0.08, 0);
    const upper = mesh(new THREE.BoxGeometry(0.05, 0.28, 0.1), RED);
    upper.position.y = -0.14;
    const tip = mesh(new THREE.BoxGeometry(0.1, 0.05, 0.1), RED);
    tip.position.set(-side * 0.04, -0.29, 0);
    pivot.add(upper, tip);
    body.add(pivot);
    return { pivot, side };
  });
  return { body, rotors, jaws };
}

/** Where the package is at every sample: on the ground, or slung under the drone while held. */
function packageTrack(flight: Flight) {
  let spot = new THREE.Vector3(flight.pickup[1], 0.15, -flight.pickup[0]);
  return flight.samples.map((s) => {
    if (s.state === "HOLDING") {
      const carried = new THREE.Vector3(s.e, Math.max(0.15, s.alt - 0.36), -s.n);
      spot = new THREE.Vector3(s.e, 0.15, -s.n);
      return carried;
    }
    return spot.clone();
  });
}

export function createScene(canvas: HTMLCanvasElement, flight: Flight) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe0ec);
  scene.fog = new THREE.Fog(0xcfe0ec, 30, 70);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const controls = new OrbitControls(camera, canvas);
  const middle = new THREE.Vector3((flight.pickup[1] + flight.drop[1]) / 2, 1, -(flight.pickup[0] + flight.drop[0]) / 2);
  camera.position.copy(middle).add(new THREE.Vector3(3, 7.5, 12));
  controls.target.copy(middle);
  controls.maxPolarAngle = Math.PI / 2.1;
  controls.maxDistance = 40;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8d8470, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(8, 16, 6);
  sun.castShadow = true;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -20;
  sun.shadow.camera.right = sun.shadow.camera.top = 20;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xd9d4c5 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground, new THREE.GridHelper(60, 60, 0xb4ad9a, 0xc6c0ae));

  const pad = (at: [number, number], color: number) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.9, 48), new THREE.MeshBasicMaterial({ color }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(at[1], 0.012, -at[0]);
    scene.add(ring);
  };
  pad(flight.pickup, 0x1f6feb);
  pad(flight.drop, RED);

  // Scenery, kept clear of the flight corridor, so height and speed are easy to judge.
  let seed = 7;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const x = middle.x + (random() - 0.5) * 44;
    const z = middle.z + (random() - 0.5) * 44;
    if (Math.hypot(x - middle.x, z - middle.z) < 9) continue;
    const size = 0.6 + random();
    if (i % 4 === 0) {
      const house = mesh(new THREE.BoxGeometry(size * 1.8, size, size * 1.3), 0xf1eee6);
      const roof = mesh(new THREE.ConeGeometry(size * 1.35, size * 0.7, 4), 0xa5533f);
      house.position.set(x, size / 2, z);
      roof.position.set(x, size * 1.35, z);
      roof.rotation.y = Math.PI / 4;
      scene.add(house, roof);
    } else {
      const trunk = mesh(new THREE.CylinderGeometry(0.08, 0.1, size * 0.7), 0x7a5a3c);
      const crown = mesh(new THREE.IcosahedronGeometry(size * 0.55), 0x5f8a58);
      trunk.position.set(x, size * 0.35, z);
      crown.position.set(x, size, z);
      scene.add(trunk, crown);
    }
  }

  const craft = drone();
  scene.add(craft.body);
  const box = mesh(new THREE.BoxGeometry(0.2, 0.3, 0.3), 0xc48a52);
  scene.add(box);
  const trail = new THREE.BufferGeometry().setFromPoints(flight.samples.map((s) => new THREE.Vector3(s.e, s.alt, -s.n)));
  const flown = new THREE.Line(trail, new THREE.LineBasicMaterial({ color: 0x1f6feb }));
  const planned = new THREE.Line(trail.clone(), new THREE.LineBasicMaterial({ color: 0x9aa7b2, transparent: true, opacity: 0.45 }));
  scene.add(planned, flown);
  const packages = packageTrack(flight);

  let sample: Sample = flight.samples[0];
  let follow = false;
  let raf = 0;
  const draw = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    if (sample.alt > 0.15) craft.rotors.forEach((r, i) => (r.rotation.y += i % 2 ? 0.9 : -0.9));
    if (follow) {
      const shift = craft.body.position.clone().sub(controls.target).multiplyScalar(0.08);
      controls.target.add(shift);
      camera.position.add(shift);
    }
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(draw);
  };

  const api = {
    show(index: number) {
      sample = flight.samples[index];
      craft.body.position.set(sample.e, Math.max(sample.alt, 0.42), -sample.n);
      craft.body.rotation.set((-sample.pitch * Math.PI) / 180, (-sample.yaw * Math.PI) / 180, (-sample.roll * Math.PI) / 180, "YXZ");
      craft.jaws.forEach(({ pivot, side }) => (pivot.rotation.z = side * (0.75 - sample.jaw * 1.15)));
      box.position.copy(packages[index]);
      trail.setDrawRange(0, index + 1);
    },
    follow(on: boolean) {
      follow = on;
      if (on) camera.position.copy(craft.body.position).add(new THREE.Vector3(1.6, 1.1, 2.6)), controls.target.copy(craft.body.position);
      else camera.position.copy(middle).add(new THREE.Vector3(3, 7.5, 12)), controls.target.copy(middle);
    },
    dispose() {
      cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
    },
  };
  api.show(0);
  draw();
  return api;
}
