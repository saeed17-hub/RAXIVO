
import * as THREE from "/three/three.module.js";

const socket = io();
const $ = id => document.getElementById(id);

let currentRoom = null;
let isHost = false;
let scene, camera, renderer, clock;
let playerCar, opponentCar;
let trackCurve;
let animationFrame = null;
let raceActive = false;
let raceFinished = false;

const keys = {};

const joystick = {
  x: 0,
  y: 0,
  active: false,
  pointerId: null
};

let progress = 0;
let previousProgress = 0;
let speed = 0;
let lane = 0;
let opponentTarget = null;
let lastUpdate = 0;
let currentLap = 0;

const TRACK_LENGTH = 1000;
const TRACK_WIDTH = 13;
const TOTAL_LAPS = 3;

function showScreen(screen) {
  ["home", "lobby", "race"].forEach(id => {
    $(id).classList.toggle("hidden", id !== screen);
  });
}

function getName() {
  return $("playerName").value.trim().slice(0, 16) || "Player";
}

function renderPlayers(players) {
  $("players").replaceChildren();

  players.forEach(player => {
    const item = document.createElement("div");
    item.className = "player";
    item.textContent =
      player.name + (player.id === socket.id ? " — أنت" : " — متصل");

    $("players").appendChild(item);
  });

  $("startBtn").disabled = !isHost || players.length < 2;
  $("startBtn").textContent =
    players.length < 2 ? "في انتظار اللاعب الثاني" : "ابدأ السباق";
}

function enterRoom(result) {
  currentRoom = result.code;
  $("displayCode").textContent = result.code;
  $("messages").replaceChildren();
  renderPlayers(result.players);
  showScreen("lobby");
}

$("createBtn").addEventListener("click", () => {
  $("homeMessage").textContent = "جاري إنشاء الغرفة...";
  isHost = true;

  socket.emit("create-room", getName(), result => {
    if (!result.success) {
      $("homeMessage").textContent = "تعذر إنشاء الغرفة.";
      return;
    }

    enterRoom(result);
    $("lobbyMessage").textContent = "ابعت الكود لصاحبك!";
  });
});

$("joinBtn").addEventListener("click", () => {
  const code = $("roomCode").value.trim().toUpperCase();

  if (!code) {
    $("homeMessage").textContent = "اكتب كود الغرفة.";
    return;
  }

  isHost = false;

  socket.emit("join-room", {
    code,
    name: getName()
  }, result => {
    if (!result.success) {
      $("homeMessage").textContent = result.message;
      return;
    }

    enterRoom(result);
    $("lobbyMessage").textContent = "دخلت الغرفة بنجاح!";
  });
});

$("copyBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(currentRoom);
    $("lobbyMessage").textContent = "تم نسخ الكود!";
  } catch {
    $("lobbyMessage").textContent = "انسخ الكود يدويًا.";
  }
});

function addMessage(message) {
  const item = document.createElement("div");
  item.className = "chat-message";

  const name = document.createElement("strong");
  name.textContent = message.name + ": ";

  const text = document.createElement("span");
  text.textContent = message.text;

  const time = document.createElement("small");
  time.textContent = " " + message.time;
  time.style.color = "#9aacc2";

  item.append(name, text, time);
  $("messages").appendChild(item);
  $("messages").scrollTop = $("messages").scrollHeight;
}

function sendMessage() {
  const input = $("chatInput");
  const message = input.value.trim();

  if (!message || !currentRoom) return;

  socket.emit("chat-message", message);
  input.value = "";
}

$("sendBtn").addEventListener("click", sendMessage);

$("chatInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendMessage();
  }
});

socket.on("new-message", addMessage);

socket.on("players-update", players => {
  renderPlayers(players);
  $("lobbyMessage").textContent = "تم تحديث اللاعبين.";
});

socket.on("opponent-left", () => {
  opponentTarget = null;

  if (raceActive) {
    $("raceStatus").textContent = "صاحبك خرج من الغرفة!";
  }
});

$("startBtn").addEventListener("click", () => {
  if (isHost) socket.emit("start-race");
});

socket.on("race-start", () => {
  startRace();
});

socket.on("lap-update", data => {
  if (data.id === socket.id) {
    currentLap = data.laps;
    $("raceStatus").textContent =
      `اللفة ${currentLap} من ${TOTAL_LAPS}`;
  }
});

socket.on("race-finished", winner => {
  raceFinished = true;
  speed = 0;

  if (winner.id === socket.id) {
    $("raceStatus").textContent = "🏆 مبروك! أنت الفائز!";
  } else {
    $("raceStatus").textContent = `🏁 ${winner.name} فاز بالسباق!`;
  }
});

$("leaveBtn").addEventListener("click", () => {
  socket.emit("leave-room");
  currentRoom = null;
  isHost = false;
  stopRace();
  showScreen("home");
});

$("backBtn").addEventListener("click", () => {
  stopRace();
  showScreen("lobby");
});

socket.on("disconnect", () => {
  currentRoom = null;
  isHost = false;
  stopRace();
  $("homeMessage").textContent = "الاتصال انقطع. ادخل الغرفة من جديد.";
  showScreen("home");
});

function makeTrack() {
  const points = [
    new THREE.Vector3(0, 0, 100),
    new THREE.Vector3(65, 0, 75),
    new THREE.Vector3(105, 0, 20),
    new THREE.Vector3(95, 0, -50),
    new THREE.Vector3(45, 0, -105),
    new THREE.Vector3(-35, 0, -115),
    new THREE.Vector3(-105, 0, -65),
    new THREE.Vector3(-120, 0, 10),
    new THREE.Vector3(-85, 0, 85),
    new THREE.Vector3(-25, 0, 120)
  ];

  trackCurve = new THREE.CatmullRomCurve3(points, true, "catmullrom", 0.5);
}

function buildRoad() {
  const segments = 400;
  const vertices = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const point = trackCurve.getPointAt(t);
    const tangent = trackCurve.getTangentAt(t).normalize();
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x);

    const left = point.clone().addScaledVector(side, TRACK_WIDTH / 2);
    const right = point.clone().addScaledVector(side, -TRACK_WIDTH / 2);

    vertices.push(left.x, 0.12, left.z);
    vertices.push(right.x, 0.12, right.z);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;

      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3)
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const road = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0x343b45,
      roughness: 0.95,
      side: THREE.DoubleSide
    })
  );

  scene.add(road);

  const edgeMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff
  });

  [-1, 1].forEach(sideSign => {
    const points = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const point = trackCurve.getPointAt(t);
      const tangent = trackCurve.getTangentAt(t);
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x);

      point.addScaledVector(side, sideSign * (TRACK_WIDTH / 2 - 0.5));
      point.y = 0.2;
      points.push(point);
    }

    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      edgeMaterial
    );

    scene.add(line);
  });
}

function makeCar(color) {
  const car = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.75, 4),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.4,
      metalness: 0.1
    })
  );

  body.position.y = 0.85;
  car.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.85, 1.8),
    new THREE.MeshStandardMaterial({
      color: 0x9edcf2,
      metalness: 0.4,
      roughness: 0.2
    })
  );

  cabin.position.set(0, 1.55, -0.2);
  car.add(cabin);

  const wheelMaterial = new THREE.MeshStandardMaterial({
    color: 0x101010
  });

  for (const x of [-1.15, 1.15]) {
    for (const z of [-1.3, 1.3]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.48, 0.3, 16),
        wheelMaterial
      );

      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.5, z);
      car.add(wheel);
    }
  }

  const lightMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffcc,
    emissive: 0x665522
  });

  for (const x of [-0.7, 0.7]) {
    const light = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.2, 0.12),
      lightMaterial
    );

    light.position.set(x, 0.9, -2.03);
    car.add(light);
  }

  return car;
}

function addTrees() {
  const trunkMaterial = new THREE.MeshStandardMaterial({
    color: 0x704326
  });

  const leafMaterial = new THREE.MeshStandardMaterial({
    color: 0x247a43
  });

  for (let i = 0; i < 90; i++) {
    const t = i / 90;
    const point = trackCurve.getPointAt(t);
    const tangent = trackCurve.getTangentAt(t);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x);

    for (const sign of [-1, 1]) {
      const distance = 15 + Math.random() * 15;
      const position = point.clone().addScaledVector(side, sign * distance);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.45, 3, 8),
        trunkMaterial
      );

      trunk.position.set(position.x, 1.5, position.z);
      scene.add(trunk);

      const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 5, 8),
        leafMaterial
      );

      leaves.position.set(position.x, 4.7, position.z);
      scene.add(leaves);
    }
  }
}

function placeCar(car, t, offset) {
  const point = trackCurve.getPointAt(t);
  const tangent = trackCurve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x);

  point.addScaledVector(side, offset);
  car.position.set(point.x, 0, point.z);
  car.rotation.y = Math.atan2(tangent.x, tangent.z);
}

function createRace() {
  const container = $("game");

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9dd8f5);
  scene.fog = new THREE.Fog(0x9dd8f5, 150, 500);

  camera = new THREE.PerspectiveCamera(
    65,
    container.clientWidth / container.clientHeight,
    0.1,
    1000
  );

  renderer = new THREE.WebGLRenderer({
    antialias: true
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  container.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x49623c, 2));

  const sunlight = new THREE.DirectionalLight(0xffffff, 2);
  sunlight.position.set(80, 120, 70);
  sunlight.castShadow = true;
  scene.add(sunlight);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1000, 1000),
    new THREE.MeshStandardMaterial({
      color: 0x387b43,
      roughness: 1
    })
  );

  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.15;
  scene.add(ground);

  makeTrack();
  buildRoad();
  addTrees();

  playerCar = makeCar(0xffb52e);
  opponentCar = makeCar(0x28a9ff);

  scene.add(playerCar);
  scene.add(opponentCar);

  progress = 0;
  previousProgress = 0;
  speed = 0;
  lane = -2.5;
  currentLap = 0;
  opponentTarget = null;
  raceFinished = false;

  resetJoystick();

  placeCar(playerCar, progress, lane);
  placeCar(opponentCar, 0, 2.5);

  clock = new THREE.Clock();
}

function resizeRace() {
  if (!renderer || !camera) return;

  const container = $("game");

  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(container.clientWidth, container.clientHeight);
}

function updatePlayer(delta) {
  const keyboardAccelerate =
    keys["ArrowUp"] || keys["w"] || keys["W"];

  const keyboardBrake =
    keys["ArrowDown"] || keys["s"] || keys["S"];

  const keyboardLeft =
    keys["ArrowLeft"] || keys["a"] || keys["A"];

  const keyboardRight =
    keys["ArrowRight"] || keys["d"] || keys["D"];

  const joystickX = Math.abs(joystick.x) > 0.12 ? joystick.x : 0;
  const joystickY = Math.abs(joystick.y) > 0.12 ? joystick.y : 0;

  const steering =
    (keyboardRight ? 1 : 0) -
    (keyboardLeft ? 1 : 0) +
    joystickX;

  const throttle = Math.max(
    keyboardAccelerate ? 1 : 0,
    Math.max(0, -joystickY)
  );

  const braking = Math.max(
    keyboardBrake ? 1 : 0,
    Math.max(0, joystickY)
  );

  if (throttle > 0) {
    speed += 18 * throttle * delta;
  } else {
    speed -= 7 * delta;
  }

  if (braking > 0) {
    speed -= 24 * braking * delta;
  }

  speed = THREE.MathUtils.clamp(speed, 0, 55);

  lane += THREE.MathUtils.clamp(steering, -1, 1) * 8 * delta;

  lane = THREE.MathUtils.clamp(
    lane,
    -TRACK_WIDTH / 2 + 1.5,
    TRACK_WIDTH / 2 - 1.5
  );

  previousProgress = progress;
  progress = (progress + speed * delta / TRACK_LENGTH) % 1;

  if (progress < previousProgress && speed > 0 && !raceFinished) {
    socket.emit("lap-complete");
  }

  placeCar(playerCar, progress, lane);
}

function updateOpponent(delta) {
  if (!opponentTarget) return;

  const target = opponentTarget;

  opponentCar.position.x = THREE.MathUtils.damp(
    opponentCar.position.x,
    target.x,
    8,
    delta
  );

  opponentCar.position.z = THREE.MathUtils.damp(
    opponentCar.position.z,
    target.z,
    8,
    delta
  );

  opponentCar.rotation.y = THREE.MathUtils.damp(
    opponentCar.rotation.y,
    target.rotation,
    8,
    delta
  );
}

function updateCamera() {
  const behind = new THREE.Vector3(0, 7, -12);
  behind.applyQuaternion(playerCar.quaternion);

  const desired = playerCar.position.clone().add(behind);
  camera.position.lerp(desired, 0.09);

  const lookAt = playerCar.position.clone();
  lookAt.y += 1.3;

  camera.lookAt(lookAt);
}

function gameLoop() {
  if (!raceActive) return;

  animationFrame = requestAnimationFrame(gameLoop);

  const delta = Math.min(clock.getDelta(), 0.05);

  if (!raceFinished) {
    updatePlayer(delta);
  }

  updateOpponent(delta);
  updateCamera();

  const now = performance.now();

  if (now - lastUpdate > 50 && !raceFinished) {
    socket.emit("player-update", {
      x: playerCar.position.x,
      z: playerCar.position.z,
      rotation: playerCar.rotation.y
    });

    lastUpdate = now;
  }

  if (!raceFinished) {
    $("raceStatus").textContent =
      `اللفة ${currentLap + 1} من ${TOTAL_LAPS} | السرعة: ${Math.round(speed * 3.6)} كم/س`;
  }

  renderer.render(scene, camera);
}

function startRace() {
  showScreen("race");

  if (renderer) stopRace();

  createRace();
  raceActive = true;
  gameLoop();
}

function stopRace() {
  raceActive = false;
  resetJoystick();

  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  if (renderer) {
    renderer.dispose();
    renderer.domElement.remove();
    renderer = null;
  }

  if (scene) {
    scene.traverse(object => {
      if (object.geometry) object.geometry.dispose();

      if (object.material) {
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];

        materials.forEach(material => material.dispose());
      }
    });
  }

  scene = null;
  camera = null;
  playerCar = null;
  opponentCar = null;
}

socket.on("opponent-update", message => {
  if (!message || !message.data) return;
  opponentTarget = message.data;
});

// التحكم بعصاية الموبايل
const joystickElement = $("joystick");
const joystickKnob = $("joystickKnob");

function resetJoystick() {
  joystick.x = 0;
  joystick.y = 0;
  joystick.active = false;
  joystick.pointerId = null;

  if (joystickKnob) {
    joystickKnob.style.transform = "translate(-50%, -50%)";
  }
}

function moveJoystick(event) {
  if (!joystick.active || event.pointerId !== joystick.pointerId) return;

  event.preventDefault();

  const rect = joystickElement.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.width / 2;

  const maxDistance = rect.width / 2 - 34;

  let dx = event.clientX - centerX;
  let dy = event.clientY - centerY;

  const distance = Math.hypot(dx, dy);

  if (distance > maxDistance) {
    const scale = maxDistance / distance;
    dx *= scale;
    dy *= scale;
  }

  joystick.x = dx / maxDistance;
  joystick.y = dy / maxDistance;

  joystickKnob.style.transform =
    `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

if (joystickElement && joystickKnob) {
  joystickElement.addEventListener("pointerdown", event => {
    if (!raceActive) return;

    event.preventDefault();

    joystick.active = true;
    joystick.pointerId = event.pointerId;

    joystickElement.setPointerCapture(event.pointerId);
    moveJoystick(event);
  });

  joystickElement.addEventListener("pointermove", moveJoystick);

  function releaseJoystick(event) {
    if (event.pointerId !== joystick.pointerId) return;
    resetJoystick();
  }

  joystickElement.addEventListener("pointerup", releaseJoystick);
  joystickElement.addEventListener("pointercancel", releaseJoystick);
  joystickElement.addEventListener("lostpointercapture", releaseJoystick);
}

// تحكم الكمبيوتر
window.addEventListener("keydown", event => {
  const target = event.target;

  const isTyping =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target.isContentEditable;

  if (isTyping) return;

  keys[event.key] = true;

  if ([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    " "
  ].includes(event.key)) {
    event.preventDefault();
  }
});

window.addEventListener("keyup", event => {
  keys[event.key] = false;
});

window.addEventListener("blur", () => {
  Object.keys(keys).forEach(key => {
    keys[key] = false;
  });

  resetJoystick();
});

window.addEventListener("resize", resizeRace);

$("homeMessage").textContent = "";
