import * as THREE from "three";

// إعداد المشهد
const scene = new THREE.Scene();

scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 45, 180);

// الكاميرا
const camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.1,
    500
);

camera.position.set(0, 5, 10);

// المحرك الرسومي
const renderer = new THREE.WebGLRenderer({
    antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

document.body.appendChild(renderer.domElement);

// الإضاءة
const sunlight = new THREE.DirectionalLight(0xffffff, 2.5);
sunlight.position.set(-10, 20, 10);
sunlight.castShadow = true;
scene.add(sunlight);

scene.add(new THREE.HemisphereLight(0xffffff, 0x526b43, 2));

// الأرض
const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500),
    new THREE.MeshStandardMaterial({ color: 0x397d42 })
);

ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
ground.receiveShadow = true;
scene.add(ground);

// الطريق
const road = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 500),
    new THREE.MeshStandardMaterial({
        color: 0x292d35,
        roughness: 0.9
    })
);

road.rotation.x = -Math.PI / 2;
road.position.z = -180;
road.receiveShadow = true;
scene.add(road);

// خطوط الطريق
for (let i = 0; i < 35; i++) {
    const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.025, 4),
        new THREE.MeshStandardMaterial({ color: 0xffffff })
    );

    line.position.set(0, 0.02, 40 - i * 12);
    scene.add(line);
}

// حواف الطريق
for (const x of [-6, 6]) {
    const edge = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.15, 500),
        new THREE.MeshStandardMaterial({ color: 0xff304e })
    );

    edge.position.set(x, 0.05, -180);
    scene.add(edge);
}

// بناء السيارة
const car = new THREE.Group();
scene.add(car);

const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xff244b,
    metalness: 0.55,
    roughness: 0.3
});

const body = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.65, 3.8),
    bodyMaterial
);

body.position.y = 0.8;
body.castShadow = true;
car.add(body);

// سقف السيارة
const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.8, 1.8),
    new THREE.MeshStandardMaterial({
        color: 0x202b42,
        metalness: 0.4,
        roughness: 0.2
    })
);

roof.position.set(0, 1.45, -0.15);
roof.castShadow = true;
car.add(roof);

// الزجاج الأمامي والخلفي
const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x6dc8ee,
    metalness: 0.7,
    roughness: 0.15
});

const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.5, 0.08),
    glassMaterial
);

windshield.position.set(0, 1.48, -1.05);
windshield.rotation.x = -0.25;
car.add(windshield);

// العجلات
const wheels = [];

for (const x of [-1.05, 1.05]) {
    for (const z of [-1.2, 1.2]) {

        const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.43, 0.43, 0.3, 24),
            new THREE.MeshStandardMaterial({ color: 0x111111 })
        );

        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.48, z);
        wheel.castShadow = true;

        car.add(wheel);
        wheels.push(wheel);
    }
}

// المصابيح الأمامية
for (const x of [-0.65, 0.65]) {
    const light = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.18, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
    );

    light.position.set(x, 0.95, -1.94);
    car.add(light);
}

// الأشجار
const trees = [];

function createTree(x, z) {

    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.25, 2, 8),
        new THREE.MeshStandardMaterial({ color: 0x69432a })
    );

    trunk.position.y = 1;
    tree.add(trunk);

    const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(1.3, 3.5, 9),
        new THREE.MeshStandardMaterial({ color: 0x176b38 })
    );

    leaves.position.y = 3;
    leaves.castShadow = true;
    tree.add(leaves);

    tree.position.set(x, 0, z);
    scene.add(tree);

    trees.push(tree);
}

for (let i = 0; i < 35; i++) {
    const z = -i * 12;

    createTree(-10 - Math.random() * 5, z);
    createTree(10 + Math.random() * 5, z);
}

// إعداد التحكم
const keys = {};

window.addEventListener("keydown", e => {
    keys[e.key.toLowerCase()] = true;
});

window.addEventListener("keyup", e => {
    keys[e.key.toLowerCase()] = false;
});

// أزرار الموبايل
function bindButton(id, key) {
    const button = document.getElementById(id);

    button.addEventListener("pointerdown", e => {
        e.preventDefault();
        keys[key] = true;
        button.setPointerCapture(e.pointerId);
    });

    const release = () => keys[key] = false;

    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
}

bindButton("left", "arrowleft");
bindButton("right", "arrowright");
bindButton("gas", "arrowup");
bindButton("brake", "arrowdown");

// حالة اللعبة
let speed = 0;
let distance = 0;
let steering = 0;

const clock = new THREE.Clock();

// تحديث اللعبة
function animate() {

    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);

    // التسارع والفرامل
    if (keys["arrowup"] || keys["w"]) {
        speed += 45 * delta;
    } else {
        speed -= 15 * delta;
    }

    if (keys["arrowdown"] || keys["s"]) {
        speed -= 65 * delta;
    }

    speed = THREE.MathUtils.clamp(speed, 0, 220);

    // التوجيه
    if (keys["arrowleft"] || keys["a"]) {
        steering = THREE.MathUtils.lerp(steering, -1, delta * 5);
    } else if (keys["arrowright"] || keys["d"]) {
        steering = THREE.MathUtils.lerp(steering, 1, delta * 5);
    } else {
        steering = THREE.MathUtils.lerp(steering, 0, delta * 4);
    }

    car.position.x += steering * speed * 0.008 * delta * 12;

    car.position.x = THREE.MathUtils.clamp(
        car.position.x,
        -4.5,
        4.5
    );

    // حركة العجلات
    wheels.forEach(wheel => {
        wheel.rotation.x += speed * delta * 0.03;
    });

    // اهتزاز بسيط للسيارة
    car.rotation.z = -steering * 0.07;

    // حركة العالم
    const movement = speed * delta * 0.12;

    trees.forEach(tree => {
        tree.position.z += movement;

        if (tree.position.z > 15) {
            tree.position.z -= 420;
        }
    });

    distance += speed * delta / 3.6;

    // الكاميرا تتبع السيارة
    camera.position.x = THREE.MathUtils.lerp(
        camera.position.x,
        car.position.x * 0.55,
        delta * 3
    );

    camera.position.y = THREE.MathUtils.lerp(
        camera.position.y,
        5,
        delta * 3
    );

    camera.lookAt(
        car.position.x * 0.3,
        0.8,
        -8
    );

    // تحديث البيانات
    document.getElementById("speed").textContent =
        Math.round(speed);

    document.getElementById("distance").textContent =
        Math.floor(distance);

    renderer.render(scene, camera);
}

animate();

// إخفاء شاشة البداية
setTimeout(() => {
    const loading = document.getElementById("loading");
    loading.style.opacity = "0";

    setTimeout(() => loading.remove(), 700);
}, 1200);

// تغيير حجم الشاشة
window.addEventListener("resize", () => {

    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(window.innerWidth, window.innerHeight);
});
