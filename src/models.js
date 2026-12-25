import * as THREE from 'three';

const furTextureCache = new Map();

function flatMat(color, roughness = 0.85, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.03,
    flatShading: true,
    ...extra,
  });
}

function softFurMat(map, color = 0xffffff, roughness = 0.88) {
  return new THREE.MeshStandardMaterial({
    color,
    map,
    roughness,
    metalness: 0.02,
    flatShading: false,
  });
}

function setShadow(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
  return obj;
}

/**
 * Generates a soft procedural fur CanvasTexture with tabby stripes,
 * mottled hairs, cheek marks, and white chest highlights.
 */
function getFurTexture(breed, variant = 'body') {
  const key = `${breed.id}_${variant}`;
  if (furTextureCache.has(key)) return furTextureCache.get(key);

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Base coat fill
  ctx.fillStyle = breed.baseHex;
  ctx.fillRect(0, 0, size, size);

  // Siamese dark mask points on head
  if (breed.hasPoints && variant === 'head') {
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.54, 14, size * 0.5, size * 0.54, 96);
    grad.addColorStop(0, breed.stripeHex);
    grad.addColorStop(0.65, 'rgba(89,61,43,0.45)');
    grad.addColorStop(1, 'rgba(89,61,43,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // Calico soft color patches
  if (breed.hasCalico) {
    ctx.fillStyle = breed.stripeHex;
    ctx.beginPath();
    ctx.ellipse(size * 0.25, size * 0.35, 65, 50, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = breed.patchHex;
    ctx.beginPath();
    ctx.ellipse(size * 0.78, size * 0.42, 62, 48, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tabby stripes
  if (breed.hasTabby) {
    ctx.strokeStyle = breed.stripeHex;
    ctx.lineCap = 'round';
    if (variant === 'head') {
      // Forehead tabby "M" stripes
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 8;
      const cx = size * 0.5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 20, size * 0.08);
        ctx.quadraticCurveTo(cx + i * 16, size * 0.26, cx + i * 26, size * 0.42);
        ctx.stroke();
      }
      // Cheek stripes radiating outward
      ctx.lineWidth = 6;
      [-1, 1].forEach((side) => {
        for (let r = 0; r < 3; r++) {
          ctx.beginPath();
          ctx.moveTo(cx + side * 44, size * (0.48 + r * 0.08));
          ctx.quadraticCurveTo(
            cx + side * 88,
            size * (0.46 + r * 0.1),
            cx + side * 116,
            size * (0.55 + r * 0.1)
          );
          ctx.stroke();
        }
      });
    } else {
      // Body & leg mackerel tabby markings
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 10;
      for (let y = 18; y < size; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y + 6);
        ctx.bezierCurveTo(size * 0.3, y - 10, size * 0.7, y + 14, size, y - 2);
        ctx.stroke();
      }
      // Subtle vertical spotting on chest area
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = breed.stripeHex;
      for (let i = 0; i < 18; i++) {
        const sx = size * (0.15 + ((i * 37) % 70) / 100);
        const sy = size * (0.18 + ((i * 53) % 68) / 100);
        ctx.beginPath();
        ctx.ellipse(sx, sy, 8, 5, (i % 3) * 0.4 - 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Soft white fur highlight streaks / grain for realistic plush feel
  for (let i = 0; i < 950; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 5 + Math.random() * 10;
    const light = Math.random() > 0.45;
    ctx.strokeStyle = light ? 'rgba(255,255,255,0.22)' : 'rgba(60,40,25,0.12)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y + len);
    ctx.stroke();
  }

  // Light chest / belly gradient for head & torso
  if (variant === 'chest') {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.45,
      8,
      size * 0.5,
      size * 0.45,
      size * 0.45
    );
    grad.addColorStop(0, breed.lightHex);
    grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  furTextureCache.set(key, tex);
  return tex;
}

/**
 * Smooth, cute upright sitting kitten model inspired by mobile pet-sim style:
 * big glossy eyes, tabby fur textures, white paws/chest, whiskers, and lively animations.
 */
export function createCatModel(breed, options = {}) {
  const root = new THREE.Group();
  root.userData.breedId = breed.id;

  const bodyTex = getFurTexture(breed, 'body');
  const headTex = getFurTexture(breed, 'head');
  const chestTex = getFurTexture(breed, 'chest');

  const bodyMat = softFurMat(bodyTex);
  const headMat = softFurMat(headTex);
  const chestMat = softFurMat(chestTex);
  const whiteFurMat = new THREE.MeshStandardMaterial({
    color: breed.lightHex,
    roughness: 0.85,
    metalness: 0.02,
  });
  const earInnerMat = new THREE.MeshStandardMaterial({
    color: breed.earInnerHex,
    roughness: 0.82,
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color: breed.noseHex,
    roughness: 0.45,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0xe6a5ad,
    roughness: 0.55,
  });
  const eyeRimMat = new THREE.MeshStandardMaterial({
    color: breed.eyeRimHex,
    roughness: 0.5,
  });
  const eyeIrisMat = new THREE.MeshStandardMaterial({
    color: breed.eyeHex,
    roughness: 0.12,
    metalness: 0.12,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0f,
    roughness: 0.08,
    metalness: 0.15,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const squintMat = new THREE.MeshStandardMaterial({ color: breed.eyeRimHex, roughness: 0.65 });
  const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Upright sitting torso (pear/plump kitten silhouette)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), bodyMat);
  torso.scale.set(0.95, 1.24, 0.92);
  torso.position.set(0, 0.46, -0.02);
  bodyGroup.add(torso);

  // Soft plush chest bib
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), chestMat);
  chest.scale.set(0.92, 1.12, 0.65);
  chest.position.set(0, 0.52, 0.22);
  bodyGroup.add(chest);

  // Rounded sitting haunches / back legs peeking at sides
  [-1, 1].forEach((side) => {
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), bodyMat);
    haunch.scale.set(0.85, 0.9, 1.12);
    haunch.position.set(side * 0.24, 0.26, -0.14);
    bodyGroup.add(haunch);

    const backPaw = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 12, 10),
      breed.hasSocks ? whiteFurMat : bodyMat
    );
    backPaw.scale.set(0.95, 0.65, 1.28);
    backPaw.position.set(side * 0.29, 0.08, 0.0);
    bodyGroup.add(backPaw);
  });

  // Upright front legs & chubby rounded white paws (classic sitting kitten pose!)
  const frontPawMat = breed.hasSocks ? whiteFurMat : bodyMat;
  [-1, 1].forEach((side) => {
    const legUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.46, 14), bodyMat);
    legUpper.position.set(side * 0.155, 0.34, 0.2);
    legUpper.rotation.x = -0.06;
    legUpper.rotation.z = side * -0.04;
    bodyGroup.add(legUpper);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.108, 0.18, 14), frontPawMat);
    sock.position.set(side * 0.16, 0.15, 0.22);
    bodyGroup.add(sock);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), frontPawMat);
    paw.scale.set(1.02, 0.68, 1.28);
    paw.position.set(side * 0.165, 0.082, 0.28);
    bodyGroup.add(paw);
  });

  // Soft neck cuff
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 16), chestMat);
  neck.position.set(0, 0.78, 0.04);
  bodyGroup.add(neck);

  // Cute big expressive kitten head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.03, 0.1);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.39, 24, 20), headMat);
  head.scale.set(1.09, 0.96, 1.0);
  headGroup.add(head);

  // Soft plump cheeks
  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), whiteFurMat);
    cheek.scale.set(1.0, 0.82, 0.78);
    cheek.position.set(side * 0.16, -0.11, 0.26);
    headGroup.add(cheek);
  });

  // Muzzle bridge & chin
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), whiteFurMat);
  muzzle.scale.set(1.22, 0.86, 0.82);
  muzzle.position.set(0, -0.105, 0.31);
  headGroup.add(muzzle);

  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), whiteFurMat);
  chin.scale.set(1.1, 0.68, 0.75);
  chin.position.set(0, -0.185, 0.3);
  headGroup.add(chin);

  // Tiny pink lower smile lip
  const smile = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), lipMat);
  smile.scale.set(1.2, 0.45, 0.55);
  smile.position.set(0, -0.15, 0.365);
  headGroup.add(smile);

  // Triangular soft pink nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), noseMat);
  nose.scale.set(1.18, 0.82, 0.72);
  nose.position.set(0, -0.055, 0.39);
  headGroup.add(nose);

  // Delicate white whiskers (3 per side)
  [-1, 1].forEach((side) => {
    for (let i = -1; i <= 1; i++) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0025, 0.28, 4), whiskerMat);
      w.position.set(side * 0.25, -0.11 + i * 0.032, 0.31);
      w.rotation.z = side * (Math.PI * 0.5 + i * 0.16);
      w.rotation.y = side * -0.25;
      headGroup.add(w);
    }
  });

  // Soft pointed kitten ears with pink inner lining (saved for twitch animation!)
  const ears = [];
  [-1, 1].forEach((side) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.26, 0.27, 0.01);
    ear.rotation.z = -side * 0.32;
    ear.rotation.x = 0.1;

    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.3, 14), headMat);
    outer.scale.set(1.0, 1.0, 0.65);
    outer.position.y = 0.1;
    ear.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.2, 12), earInnerMat);
    inner.scale.set(1.0, 1.0, 0.45);
    inner.position.set(0, 0.08, 0.045);
    ear.add(inner);

    headGroup.add(ear);
    ears.push(ear);
  });

  // Big glossy kitten eyes (signature look from the reference image!)
  const eyesOpen = [];
  const eyesSquint = [];
  const eyeDrops = [];

  [-1, 1].forEach((side) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.155, 0.045, 0.32);

    // Subtle dark eyeliner rim
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.106, 16, 14), eyeRimMat);
    rim.scale.set(1.06, 1.04, 0.56);
    eyeGroup.add(rim);

    // Deep glossy iris (saved so it can turn irritated red when messy!)
    const irisMatClone = eyeIrisMat.clone();
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.096, 16, 14), irisMatClone);
    iris.scale.set(1.02, 1.02, 0.58);
    iris.position.z = 0.012;
    eyeGroup.add(iris);
    eyeGroup.userData.irisMat = irisMatClone;
    eyeGroup.userData.normalHex = new THREE.Color(breed.eyeHex).getHex();

    // Big adorable dark pupil
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), pupilMat);
    pupil.scale.set(1.0, 1.0, 0.5);
    pupil.position.z = 0.036;
    eyeGroup.add(pupil);

    // Primary bright specular catchlight
    const glint1 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), glintMat);
    glint1.position.set(0.032, 0.036, 0.072);
    eyeGroup.add(glint1);

    // Secondary smaller catchlight for wet glossy life-like look
    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), glintMat);
    glint2.position.set(-0.028, -0.028, 0.072);
    eyeGroup.add(glint2);

    headGroup.add(eyeGroup);
    eyesOpen.push(eyeGroup);

    // Squinting / blinking curved lid
    const squint = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.045), squintMat);
    squint.position.set(side * 0.155, 0.04, 0.36);
    squint.rotation.z = side * 0.2;
    squint.visible = false;
    headGroup.add(squint);
    eyesSquint.push(squint);

    // Watery tear sparkle for grooming step 2
    const tearMat = new THREE.MeshStandardMaterial({
      color: 0x7fd8ff,
      roughness: 0.1,
      transparent: true,
      opacity: 0.92,
      emissive: 0x3aa8dd,
      emissiveIntensity: 0.3,
    });
    const tear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), tearMat);
    tear.scale.set(0.85, 1.25, 0.85);
    tear.position.set(side * 0.2, -0.06, 0.36);
    tear.visible = false;
    headGroup.add(tear);
    eyeDrops.push(tear);
  });

  // Soft curved tail peeking from behind
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.22, -0.32);
  bodyGroup.add(tailPivot);

  const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.078, 0.42, 10), bodyMat);
  tailSeg1.position.set(0.08, 0.1, -0.18);
  tailSeg1.rotation.x = -1.05;
  tailSeg1.rotation.z = -0.35;
  tailPivot.add(tailSeg1);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), bodyMat);
  tailTip.position.set(0.18, 0.22, -0.36);
  tailPivot.add(tailTip);

  // Hitbox helper for easy tapping/raycasting
  const hitBox = new THREE.Mesh(
    new THREE.SphereGeometry(0.76, 8, 6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.65, 0.1);
  hitBox.userData.catRoot = root;
  root.add(hitBox);

  const state = {
    bodyGroup,
    headGroup,
    tailPivot,
    ears,
    eyesOpen,
    eyesSquint,
    eyeDrops,
    mood: options.mood || 'neutral',
    phase: Math.random() * Math.PI * 2,
    blinkTimer: 1.5 + Math.random() * 2.5,
    twitchTimer: 2.2 + Math.random() * 3.0,
    twitchingEar: -1,
    isBlinking: false,
    eyesClean: [true, true],
    eyeHeal: [1, 1],
    fluffAmount: 0,
    lookX: 0,
    lookY: 0,
    recoil: 0,
    purrShiver: 0,
    dirtPatches: [],
    pests: [],
  };

  root.userData.catState = state;
  root.userData.hitBox = hitBox;
  setShadow(root, true, true);

  return root;
}

/**
 * Adds groomable mud patches and buzzing flies onto a kitten model.
 */
export function attachGroomingMess(catRoot, dirtCount = 4, pestCount = 3) {
  const st = catRoot.userData.catState;
  clearGroomingMess(catRoot);

  st.mood = 'grumpy';
  st.eyesClean = [false, false];
  st.eyeHeal = [0, 0];
  st.eyesOpen.forEach((eg) => {
    if (eg.userData.irisMat) eg.userData.irisMat.color.setHex(0xd92638);
  });
  st.eyeDrops.forEach((d) => {
    d.visible = true;
  });

  const dirtSpots = [
    new THREE.Vector3(0.24, 0.56, 0.25),
    new THREE.Vector3(-0.24, 0.54, 0.25),
    new THREE.Vector3(0.02, 0.42, 0.34),
    new THREE.Vector3(-0.18, 1.24, 0.26), // forehead mud like Image 2
    new THREE.Vector3(0.22, 0.94, 0.34),
    new THREE.Vector3(0.0, 0.72, 0.33),
  ];

  const mudColors = [0x7d5536, 0x6b472d, 0x8a6140];
  for (let i = 0; i < Math.min(dirtCount, dirtSpots.length); i++) {
    const isLeaf = i === dirtCount - 1 || i === 3;
    let patch;
    if (isLeaf) {
      const leafMat = flatMat(i % 2 === 0 ? 0x6ea352 : 0xd98a3b, 0.85);
      patch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.12), leafMat);
      patch.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.45;
      patch.userData.isLeaf = true;
    } else {
      const mat = flatMat(mudColors[i % mudColors.length], 0.95);
      patch = new THREE.Mesh(new THREE.SphereGeometry(0.125, 8, 7), mat);
      patch.scale.set(1.18, 0.48, 0.88);
      patch.userData.isLeaf = false;
    }
    patch.position.copy(dirtSpots[i]);
    patch.lookAt(0, 0.65, 0.8);
    patch.userData.progress = 0;
    patch.userData.baseScale = patch.scale.clone();
    patch.castShadow = false;
    catRoot.add(patch);
    st.dirtPatches.push(patch);
  }

  const flyMat = flatMat(0x2a2626, 0.6);
  const wingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < pestCount; i++) {
    const fly = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), flyMat.clone());
    fly.add(body);

    const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.06), wingMat);
    w1.position.set(0.05, 0.04, 0);
    w1.rotation.x = Math.PI * 0.3;
    fly.add(w1);

    const w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.06), wingMat);
    w2.position.set(-0.05, 0.04, 0);
    w2.rotation.x = Math.PI * 0.3;
    fly.add(w2);

    const angle = (i / pestCount) * Math.PI * 2;
    fly.userData = {
      alive: true,
      dying: false,
      dieTimer: 0,
      hp: 1.0, // requires brief steady spray (~0.55s) for real feel!
      bodyMesh: body,
      angle,
      radius: 0.56 + (i % 2) * 0.14,
      height: 0.9 + (i % 3) * 0.2,
      speed: 1.9 + (i % 2) * 0.5,
      wings: [w1, w2],
    };
    catRoot.add(fly);
    st.pests.push(fly);
  }
}

export function clearGroomingMess(catRoot) {
  const st = catRoot.userData.catState;
  st.dirtPatches.forEach((p) => catRoot.remove(p));
  st.pests.forEach((f) => catRoot.remove(f));
  st.dirtPatches = [];
  st.pests = [];
  st.eyesClean = [true, true];
  st.eyeHeal = [1, 1];
  st.fluffAmount = 0;
  st.eyesOpen.forEach((eg) => {
    if (eg.userData.irisMat && eg.userData.normalHex !== undefined) {
      eg.userData.irisMat.color.setHex(eg.userData.normalHex);
    }
  });
  st.eyeDrops.forEach((d) => {
    d.visible = false;
  });
}

/**
 * Updates lively kitten breathing, blinking, ear twitch, head tilt, tail wag & orbiting flies.
 */
export function updateCatAnimation(catRoot, dt, time) {
  const st = catRoot.userData.catState;
  if (!st) return;

  const breath = Math.sin(time * 2.9 + st.phase);
  const fluffBoost = 1 + (st.fluffAmount || 0) * 0.085;
  st.bodyGroup.scale.y = (1 + breath * 0.028) * fluffBoost;
  st.bodyGroup.scale.x = (1 - breath * 0.012) * fluffBoost;

  // Decay recoil & apply gentle purr shiver during drying/happy
  st.recoil = Math.max(0, (st.recoil || 0) - dt * 3.8);
  const shiver = (st.purrShiver || 0) * Math.sin(time * 48) * 0.014;
  st.bodyGroup.position.x = shiver;
  st.bodyGroup.position.y = Math.sin(st.recoil * Math.PI) * 0.035;

  // Tail wag (realistic smooth sway -> excited wag when happy)
  const wagSpeed = st.mood === 'happy' ? 8.2 : st.mood === 'grumpy' ? 1.6 : 2.8;
  const wagAmp = st.mood === 'happy' ? 0.42 : 0.2;
  st.tailPivot.rotation.y = Math.sin(time * wagSpeed + st.phase) * wagAmp;

  // Smooth head tracking toward grooming tool/pointer + mood tilt
  const trackYaw = Math.max(-0.34, Math.min(0.34, (st.lookX || 0) * 0.35));
  const trackPitch = Math.max(-0.2, Math.min(0.2, -(st.lookY || 0) * 0.22));
  st.headGroup.rotation.y += (trackYaw - st.headGroup.rotation.y) * Math.min(1, dt * 6);

  if (st.mood === 'happy') {
    st.headGroup.rotation.z = Math.sin(time * 2.5 + st.phase) * 0.12;
    st.headGroup.rotation.x = -0.05 + trackPitch + Math.sin(time * 4.8 + st.phase) * 0.03;
    st.headGroup.position.y = 1.03 + Math.abs(Math.sin(time * 4.8 + st.phase)) * 0.022;
  } else if (st.mood === 'grumpy') {
    st.headGroup.rotation.z = Math.sin(time * 1.3 + st.phase) * 0.05 + st.recoil * 0.14;
    st.headGroup.rotation.x = 0.08 + trackPitch - st.recoil * 0.12;
    st.headGroup.position.y = 1.01;
  } else {
    st.headGroup.rotation.z = Math.sin(time * 1.2 + st.phase) * 0.07;
    st.headGroup.rotation.x = trackPitch + Math.sin(time * 1.6 + st.phase) * 0.025;
    st.headGroup.position.y = 1.03;
  }

  // Cute occasional ear twitch
  st.twitchTimer -= dt;
  if (st.twitchTimer <= 0) {
    if (st.twitchingEar >= 0) {
      st.ears[st.twitchingEar].rotation.z = (st.twitchingEar === 0 ? 1 : -1) * 0.32;
      st.twitchingEar = -1;
      st.twitchTimer = 2.6 + Math.random() * 3.0;
    } else {
      st.twitchingEar = Math.random() > 0.5 ? 0 : 1;
      st.twitchTimer = 0.14;
    }
  }
  if (st.twitchingEar >= 0) {
    const base = (st.twitchingEar === 0 ? 1 : -1) * 0.32;
    st.ears[st.twitchingEar].rotation.z = base + Math.sin(time * 55) * 0.18;
  }

  // Blinking logic
  st.blinkTimer -= dt;
  if (st.blinkTimer <= 0) {
    if (st.isBlinking) {
      st.isBlinking = false;
      st.blinkTimer = 2.0 + Math.random() * 2.8;
    } else {
      st.isBlinking = true;
      st.blinkTimer = 0.15;
    }
  }

  // Per-eye smooth color fade from irritated red -> healthy glossy iris!
  const redCol = new THREE.Color(0xd92638);
  [0, 1].forEach((idx) => {
    const showBlink = st.isBlinking;
    st.eyesOpen[idx].visible = !showBlink;
    st.eyesSquint[idx].visible = showBlink;
    if (st.eyesOpen[idx].userData.irisMat) {
      const heal = st.eyeHeal ? st.eyeHeal[idx] : st.eyesClean[idx] ? 1 : 0;
      const normalCol = new THREE.Color(st.eyesOpen[idx].userData.normalHex);
      st.eyesOpen[idx].userData.irisMat.color.copy(redCol).lerp(normalCol, heal);
    }
    if (st.eyeDrops[idx].visible) {
      const pulse = 1 + Math.sin(time * 5.0 + idx) * 0.15;
      st.eyeDrops[idx].scale.set(0.85 * pulse, 1.25 * pulse, 0.85 * pulse);
    }
  });

  // Animate alive & shrinking/dropping flies
  st.pests.forEach((fly) => {
    if (fly.userData.dying) {
      fly.userData.dieTimer += dt;
      const t = Math.min(1, fly.userData.dieTimer / 0.25);
      fly.position.y -= dt * 2.6;
      fly.scale.setScalar(Math.max(0.01, 1 - t));
      fly.userData.bodyMesh.material.color.setHex(t < 0.35 ? 0xffffff : 0x2a2626);
      if (t >= 1) {
        fly.visible = false;
        fly.userData.dying = false;
      }
      return;
    }
    if (!fly.userData.alive) return;
    fly.userData.angle += dt * fly.userData.speed;
    const a = fly.userData.angle;
    fly.position.set(
      Math.cos(a) * fly.userData.radius,
      fly.userData.height + Math.sin(time * 6 + a) * 0.08,
      Math.sin(a) * fly.userData.radius + 0.18
    );
    fly.rotation.y = -a;
    const flap = Math.sin(time * 42) * 0.7;
    fly.userData.wings[0].rotation.z = flap;
    fly.userData.wings[1].rotation.z = -flap;
  });
}

/**
 * Realistic animated NPC Customer with articulated swinging legs & arms,
 * eyeglasses on Granny (matching Image 1 & 2!), and optional hand-carried Pet Carrier.
 */
export function createCustomerModel(archetype) {
  const root = new THREE.Group();
  const s = archetype.scale || 1.0;

  const skinMat = flatMat(archetype.skin);
  const outfitMat = flatMat(archetype.outfit);
  const accentMat = flatMat(archetype.accent);
  const pantsMat = flatMat(archetype.pants || 0x3b4048);
  const shoeMat = flatMat(archetype.shoes || 0x523b31);
  const hairMat = flatMat(archetype.hair);
  const eyeMat = flatMat(0x2a1f1b, 0.3);

  const body = new THREE.Group();
  body.scale.setScalar(s);
  root.add(body);

  // Articulated Legs (pivot at hips for real walking stride!)
  const legPivots = [];
  [-0.14, 0.14].forEach((x) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.52, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.46, 8), pantsMat);
    leg.position.y = -0.22;
    hip.add(leg);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), shoeMat);
    shoe.scale.set(0.85, 0.52, 1.35);
    shoe.position.set(0, -0.45, 0.05);
    hip.add(shoe);
    body.add(hip);
    legPivots.push(hip);
  });

  // Torso / outfit
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.72, 10), outfitMat);
  torso.position.set(0, 0.84, 0);
  body.add(torso);

  // Distinct outfit details
  if (archetype.id === 'granny') {
    // Cozy wrapped scarf + red cardigan buttons (Image 1 & 2!)
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 7, 12), accentMat);
    scarf.rotation.x = Math.PI * 0.5;
    scarf.position.set(0, 1.15, 0);
    body.add(scarf);
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.07), accentMat);
    scarfTail.position.set(0.12, 0.96, 0.27);
    scarfTail.rotation.z = -0.1;
    body.add(scarfTail);
    [0.98, 0.82, 0.66].forEach((y) => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), flatMat(0x222222));
      btn.position.set(0, y, 0.31);
      body.add(btn);
    });
  } else if (archetype.id === 'office') {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.05), accentMat);
    tie.position.set(0, 0.91, 0.29);
    body.add(tie);
  } else if (archetype.id === 'chef') {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 10), accentMat);
    scarf.rotation.x = Math.PI * 0.5;
    scarf.position.set(0, 1.17, 0);
    body.add(scarf);
  } else if (archetype.id === 'kid') {
    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.05), accentMat);
    bib.position.set(0, 0.96, 0.28);
    body.add(bib);
  }

  // Articulated Arms (pivot at shoulders for real walking swing!)
  const armPivots = [];
  [-0.36, 0.36].forEach((x) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, 1.12, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.48, 8), outfitMat);
    arm.position.set(x > 0 ? 0.04 : -0.04, -0.22, 0);
    arm.rotation.z = x > 0 ? 0.16 : -0.16;
    shoulder.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 6), skinMat);
    hand.position.set(x > 0 ? 0.08 : -0.08, -0.46, 0);
    shoulder.add(hand);
    body.add(shoulder);
    armPivots.push(shoulder);
  });

  // Hand-held mini Pet Carrier attached to right hand while walking!
  const carryCrate = new THREE.Group();
  carryCrate.position.set(-0.1, -0.68, 0.04);
  const ccBot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.32), flatMat(0x8a4b38));
  ccBot.position.y = 0.08;
  carryCrate.add(ccBot);
  const ccTop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.34), flatMat(0xf4f0ea));
  ccTop.position.y = 0.24;
  carryCrate.add(ccTop);
  const ccDoor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.03), flatMat(0x4a5568));
  ccDoor.position.set(0, 0.15, 0.17);
  carryCrate.add(ccDoor);
  const ccHandle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 5, 10, Math.PI), flatMat(0x8a4b38));
  ccHandle.position.y = 0.32;
  carryCrate.add(ccHandle);
  armPivots[0].add(carryCrate);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.295, 12, 10), skinMat);
  head.position.set(0, 1.44, 0);
  body.add(head);

  // Ears
  [-0.28, 0.28].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), skinMat);
    ear.position.set(x, 1.42, -0.02);
    body.add(ear);
  });

  // Eyes + Eyeglasses for Granny
  [-0.1, 0.1].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), eyeMat);
    eye.position.set(x, 1.46, 0.26);
    body.add(eye);
  });

  if (archetype.hasGlasses) {
    const frameMat = flatMat(0x4a2c22, 0.4);
    [-0.105, 0.105].forEach((x) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 14), frameMat);
      rim.position.set(x, 1.46, 0.285);
      body.add(rim);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.018), frameMat);
    bridge.position.set(0, 1.47, 0.29);
    body.add(bridge);
  }

  // Cheeks
  const blushMat = flatMat(0xf5a3a9, 0.9);
  [-0.15, 0.15].forEach((x) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), blushMat);
    cheek.scale.set(1, 0.6, 0.5);
    cheek.position.set(x, 1.38, 0.245);
    body.add(cheek);
  });

  // Hair / Hat
  if (archetype.id === 'granny') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    hair.position.set(0, 1.47, -0.02);
    body.add(hair);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 7), hairMat);
    puff.scale.set(1.2, 0.8, 1.0);
    puff.position.set(0, 1.72, 0.06);
    body.add(puff);
  } else if (archetype.id === 'chef') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.16, 10), flatMat(0xffffff));
    brim.position.set(0, 1.72, 0);
    body.add(brim);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 9, 7), flatMat(0xffffff));
    puff.scale.set(1.05, 0.72, 1.05);
    puff.position.set(0, 1.88, 0);
    body.add(puff);
  } else if (archetype.id === 'kid') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), accentMat);
    cap.position.set(0, 1.49, 0);
    body.add(cap);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.22), accentMat);
    visor.position.set(0, 1.54, 0.26);
    body.add(visor);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hair.position.set(0, 1.48, -0.02);
    body.add(hair);
  }

  root.userData.body = body;
  root.userData.legPivots = legPivots;
  root.userData.armPivots = armPivots;
  root.userData.carryCrate = carryCrate;
  setShadow(root, true, true);
  return root;
}

/**
 * Updates realistic walking stride (legs + arms swing opposite with bounce).
 */
export function updateCustomerWalk(customerMesh, walking, time) {
  const { body, legPivots, armPivots } = customerMesh.userData;
  if (!legPivots || !armPivots) return;
  if (walking) {
    const s = Math.sin(time * 9.5);
    legPivots[0].rotation.x = s * 0.55;
    legPivots[1].rotation.x = -s * 0.55;
    armPivots[0].rotation.x = -s * 0.25; // steadier while holding crate
    armPivots[1].rotation.x = s * 0.48;
    body.position.y = Math.abs(s) * 0.075;
  } else {
    legPivots[0].rotation.x *= 0.8;
    legPivots[1].rotation.x *= 0.8;
    armPivots[0].rotation.x *= 0.8;
    armPivots[1].rotation.x *= 0.8;
    body.position.y *= 0.8;
  }
}

/**
 * Detailed chunky stylized 3D Grooming Tools.
 */
export function createToolModels() {
  // 1. Bug Spray Bottle (pastel teal rounded body, label band, white trigger nozzle)
  const spray = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.34, 12), flatMat(0x6ad4b6));
  sBody.position.y = 0.08;
  spray.add(sBody);
  const sShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 8), flatMat(0x6ad4b6));
  sShoulder.scale.set(1, 0.55, 1);
  sShoulder.position.y = 0.25;
  spray.add(sShoulder);
  const sLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.129, 0.134, 0.13, 12), flatMat(0xfff1a8));
  sLabel.position.y = 0.06;
  spray.add(sLabel);
  const sNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.11, 10), flatMat(0xffffff));
  sNeck.position.y = 0.33;
  spray.add(sNeck);
  const sHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.11), flatMat(0xffffff));
  sHead.position.set(0.04, 0.4, 0);
  spray.add(sHead);
  const sTip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 8), flatMat(0xff9c7c));
  sTip.rotation.z = Math.PI * 0.5;
  sTip.position.set(0.17, 0.4, 0);
  spray.add(sTip);
  const sTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.06), flatMat(0xff9c7c));
  sTrigger.position.set(0.1, 0.31, 0);
  sTrigger.rotation.z = 0.28;
  spray.add(sTrigger);
  spray.userData.trigger = sTrigger;
  spray.visible = false;

  // 2. Eye Dropper (translucent glass, aqua tip, squishy coral/pink rubber bulb)
  const dropper = new THREE.Group();
  const dGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.048, 0.26, 12),
    new THREE.MeshStandardMaterial({ color: 0xe6f8ff, roughness: 0.1, transparent: true, opacity: 0.78 })
  );
  dGlass.position.y = 0.08;
  dropper.add(dGlass);
  const dTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.048, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: 0x56c5e8, roughness: 0.2, transparent: true, opacity: 0.92 })
  );
  dTip.rotation.x = Math.PI;
  dTip.position.y = -0.11;
  dropper.add(dTip);
  const dCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 12), flatMat(0xffffff));
  dCollar.position.y = 0.22;
  dropper.add(dCollar);
  const dBulb = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), flatMat(0xf78da7));
  dBulb.scale.set(0.95, 1.32, 0.95);
  dBulb.position.y = 0.32;
  dropper.add(dBulb);
  dropper.userData.bulb = dBulb;
  dropper.rotation.z = 0.38;
  dropper.visible = false;

  // 3. De-Mudding Brush (warm wood handle, rounded back, grid of cream/gold bristles)
  const brush = new THREE.Group();
  const bBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.085, 0.18), flatMat(0xc48b5c));
  bBack.position.y = 0.14;
  brush.add(bBack);
  const bTrim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.16), flatMat(0xf7d98c));
  bTrim.position.y = 0.185;
  brush.add(bTrim);
  // Grid of soft cream/gold bristles facing down
  const bristleMat = flatMat(0xfff1cc);
  for (let bx = -0.11; bx <= 0.11; bx += 0.055) {
    for (let bz = -0.055; bz <= 0.055; bz += 0.055) {
      const tuft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.09, 5), bristleMat);
      tuft.position.set(bx, 0.06, bz);
      brush.add(tuft);
    }
  }
  const bHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.28, 10), flatMat(0x9e673e));
  bHandle.rotation.z = Math.PI * 0.5;
  bHandle.position.set(-0.27, 0.14, 0);
  brush.add(bHandle);
  brush.visible = false;

  // 4. Pastel-Yellow Handheld Blow Dryer (final fluff & shine polish step)
  const dryer = new THREE.Group();
  const drBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.34, 12), flatMat(0xffe07d));
  drBarrel.rotation.z = Math.PI * 0.5;
  drBarrel.position.set(0.04, 0.16, 0);
  dryer.add(drBarrel);
  const drNozzle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.24), flatMat(0xffffff));
  drNozzle.position.set(0.24, 0.16, 0);
  dryer.add(drNozzle);
  const drBack = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), flatMat(0xff9eb5));
  drBack.scale.set(0.55, 1, 1);
  drBack.position.set(-0.13, 0.16, 0);
  dryer.add(drBack);
  const drHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.26, 10), flatMat(0xf5c856));
  drHandle.position.set(-0.04, 0.0, 0);
  drHandle.rotation.z = -0.2;
  dryer.add(drHandle);
  dryer.visible = false;

  // 5. Pet Carrier (rounded pastel blue/cream crate with top handle & wire door slats)
  const carrier = new THREE.Group();
  const cBottom = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.26, 0.62), flatMat(0x88cbe6));
  cBottom.position.y = 0.13;
  carrier.add(cBottom);
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.64), flatMat(0xfff1dc));
  cTop.position.y = 0.4;
  carrier.add(cTop);
  const cDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.42), flatMat(0x4a5568));
  cDoorFrame.position.set(0.415, 0.27, 0);
  carrier.add(cDoorFrame);
  // Wire-style front door slats
  const slatMat = flatMat(0xcbd5e0, 0.4);
  for (let z = -0.14; z <= 0.14; z += 0.07) {
    const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), slatMat);
    slat.position.set(0.445, 0.27, z);
    carrier.add(slat);
  }
  const cHandle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 12, Math.PI), flatMat(0x88cbe6));
  cHandle.position.y = 0.54;
  carrier.add(cHandle);
  carrier.visible = false;

  return { spray, dropper, brush, dryer, carrier };
}
