import * as THREE from 'three';

function flatMat(color, roughness = 0.88, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.03,
    flatShading: true,
    ...extra,
  });
}

function makeShingleTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c5552';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#3d3735';
  ctx.lineWidth = 2;
  for (let y = 0; y < 128; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
    const off = (y / 16) % 2 === 0 ? 0 : 12;
    for (let x = off; x < 128; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 16);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8dce0';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle concrete speckle
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(90,98,108,0.1)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Sidewalk expansion joints
  ctx.strokeStyle = '#b4bcc4';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeRect(130, 2, 124, 124);
  ctx.strokeRect(2, 130, 124, 124);
  ctx.strokeRect(130, 130, 124, 124);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#474c54';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CozyShopScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x63b7f2);
    this.scene.fog = new THREE.Fog(0xa8daf9, 18, 42);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    this.camPosCurrent = new THREE.Vector3(0.4, 5.75, 9.8);
    this.camLookCurrent = new THREE.Vector3(0.3, 1.0, -0.4);
    this.camPosTarget = this.camPosCurrent.clone();
    this.camLookTarget = this.camLookCurrent.clone();
    this.mode = 'overview'; // 'overview' | 'groom'
    this.pivotX = 0;
    this.pivotY = 0;

    // Key world anchors
    this.anchors = {
      customerEntry: new THREE.Vector3(-4.2, 0, -5.8),
      customerSpot: new THREE.Vector3(-1.85, 0, -1.55),
      groomCustomerSpot: new THREE.Vector3(-0.68, 0, 0.42),
      groomTableTop: new THREE.Vector3(0.0, 1.38, 1.55),
      carrierSpot: new THREE.Vector3(-1.35, 1.26, -0.45),
    };

    // Upgradeable references
    this.decorPlants = new THREE.Group();
    this.decorRug = null;
    this.clouds = [];
    this.penSlots = [];
    this.particles = [];
    this._particleGeo = new THREE.SphereGeometry(0.08, 6, 5);

    this._setupLights();
    this._buildNeighborhood();
    this._buildCounter();
    this._buildGroomingTable();
    this._buildCatPens();
    this._buildDecor();

    this.resize();
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xbce6ff, 0xd8c3a5, 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff8e6, 1.45);
    sun.position.set(6, 12, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 30;
    sun.shadow.camera.left = -9;
    sun.shadow.camera.right = 9;
    sun.shadow.camera.top = 9;
    sun.shadow.camera.bottom = -9;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xcfe8ff, 0.45);
    fill.position.set(-7, 6, -5);
    this.scene.add(fill);
  }

  _buildNeighborhood() {
    // 1. Foreground Sunny Concrete Sidewalk Patio (where the cat shop operates!)
    const sidewalkTex = makeSidewalkTexture();
    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.4, 8.2),
      new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.92 })
    );
    sidewalk.position.set(0, -0.2, 0.9);
    sidewalk.receiveShadow = true;
    this.scene.add(sidewalk);

    // 2. Signature Yellow Curb (matching reference image!)
    const curbFront = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.24, 0.42),
      flatMat(0xf0c94f, 0.78)
    );
    curbFront.position.set(0, -0.02, -3.22);
    curbFront.receiveShadow = true;
    this.scene.add(curbFront);

    // 3. Asphalt Suburban Street / Road
    const asphaltTex = makeAsphaltTexture();
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.2, 5.8),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.94 })
    );
    road.position.set(0, -0.22, -6.3);
    road.receiveShadow = true;
    this.scene.add(road);

    // Crisp white road lane lines / crosswalk
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f8 });
    for (let x = -12; x <= 12; x += 3.6) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.22), lineMat);
      dash.rotation.x = -Math.PI * 0.5;
      dash.position.set(x, -0.105, -6.3);
      this.scene.add(dash);
    }
    for (let z = -8.4; z <= -4.2; z += 0.85) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.4), lineMat);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(-4.6, -0.104, z);
      this.scene.add(stripe);
    }

    // Opposite Yellow Curb
    const curbFar = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.24, 0.4),
      flatMat(0xf0c94f, 0.78)
    );
    curbFar.position.set(0, -0.02, -9.35);
    this.scene.add(curbFar);

    // 4. Across-the-street Green Lawn
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(40, 0.3, 14),
      flatMat(0x6fa85b, 0.96)
    );
    lawn.position.set(0, -0.14, -16.5);
    lawn.receiveShadow = true;
    this.scene.add(lawn);

    const shingleTex = makeShingleTexture();

    // 5. Left Suburban Garage House (terracotta roof + white garage door)
    const leftHouse = new THREE.Group();
    leftHouse.position.set(-6.4, 0, -13.2);
    const lBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.1, 4.6), flatMat(0xded5c8));
    lBody.position.y = 1.55;
    leftHouse.add(lBody);
    const lRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 1.8, 4), flatMat(0xd6744c));
    lRoof.rotation.y = Math.PI * 0.25;
    lRoof.scale.set(1.05, 1.0, 0.85);
    lRoof.position.y = 4.0;
    leftHouse.add(lRoof);
    const garageDoor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.15, 0.14), flatMat(0xf4f5f7));
    garageDoor.position.set(-0.4, 1.08, 2.31);
    leftHouse.add(garageDoor);
    // Horizontal garage panel lines
    for (let y = 0.5; y <= 1.85; y += 0.45) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.04, 0.16), flatMat(0xd4dae0));
      slat.position.set(-0.4, y, 2.32);
      leftHouse.add(slat);
    }
    this.scene.add(leftHouse);

    // Cute green mailbox near left curb
    const mailbox = new THREE.Group();
    mailbox.position.set(-4.3, 0, -10.3);
    const mbPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), flatMat(0xd9a86c));
    mbPost.position.y = 0.55;
    mailbox.add(mbPost);
    const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.34), flatMat(0x52b068));
    mbBox.position.y = 1.16;
    mailbox.add(mbBox);
    this.scene.add(mailbox);

    // 6. Right Cozy Suburban House (shingle roof, cream walls, white framed window, stone base)
    const rightHouse = new THREE.Group();
    rightHouse.position.set(5.2, 0, -12.6);
    const rBody = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.8, 4.8), flatMat(0xede1c9));
    rBody.position.y = 1.9;
    rightHouse.add(rBody);
    // Stone lower trim
    const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(6.7, 1.1, 4.9), flatMat(0x9f8b76));
    stoneBase.position.y = 0.55;
    rightHouse.add(stoneBase);
    // Pitched shingle roof
    const rRoof = new THREE.Mesh(
      new THREE.ConeGeometry(5.2, 2.7, 4),
      new THREE.MeshStandardMaterial({ map: shingleTex, roughness: 0.92 })
    );
    rRoof.rotation.y = Math.PI * 0.25;
    rRoof.scale.set(1.06, 1.0, 0.88);
    rRoof.position.y = 5.1;
    rightHouse.add(rRoof);
    // Large white framed window
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.75, 0.16), flatMat(0xffffff));
    winFrame.position.set(-0.5, 2.15, 2.42);
    rightHouse.add(winFrame);
    const winGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.78, 1.45),
      new THREE.MeshBasicMaterial({ color: 0xaad8f5 })
    );
    winGlass.position.set(-0.5, 2.15, 2.51);
    rightHouse.add(winGlass);
    // Window cross panes
    const wV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.2), flatMat(0xffffff));
    wV.position.set(-0.5, 2.15, 2.44);
    rightHouse.add(wV);
    const wH = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.2), flatMat(0xffffff));
    wH.position.set(-0.5, 2.15, 2.44);
    rightHouse.add(wH);
    this.scene.add(rightHouse);

    // 7. Big Leafy Center Tree (between houses like in reference image!)
    this._addTree(new THREE.Vector3(-0.4, 0, -10.8), 1.35);
    this._addTree(new THREE.Vector3(-10.5, 0, -11.5), 1.15);
    this._addTree(new THREE.Vector3(10.2, 0, -11.8), 1.25);

    // Fluffy sky clouds drifting gently
    const cloudPositions = [
      [-8, 9.5, -24],
      [-1.5, 10.6, -26],
      [6.5, 9.2, -23],
      [12, 10.2, -25],
    ];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    cloudPositions.forEach(([x, y, z], i) => {
      const cloud = new THREE.Group();
      cloud.position.set(x, y, z);
      for (let p = -1; p <= 1; p++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(p === 0 ? 1.5 : 1.05, 10, 8),
          cloudMat
        );
        puff.scale.set(1.25, 0.65, 0.8);
        puff.position.set(p * 1.15, p === 0 ? 0.2 : 0, 0);
        cloud.add(puff);
      }
      this.scene.add(cloud);
      this.clouds.push({ group: cloud, baseX: x, speed: 0.12 + i * 0.03 });
    });
  }

  _addTree(pos, scale = 1) {
    const tree = new THREE.Group();
    tree.position.copy(pos);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 3.2, 8), flatMat(0x6e5139));
    trunk.position.y = 1.6;
    tree.add(trunk);

    const leafColors = [0x4c7a3d, 0x5c8f46, 0x3d6630];
    const blobs = [
      [0, 4.1, 0, 1.85],
      [-1.1, 3.5, 0.5, 1.25],
      [1.15, 3.6, -0.3, 1.3],
      [0.2, 5.2, -0.2, 1.15],
    ];
    blobs.forEach(([x, y, z, r], i) => {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), flatMat(leafColors[i % leafColors.length]));
      b.position.set(x, y, z);
      tree.add(b);
    });

    this.scene.add(tree);
  }

  _buildCounter() {
    const group = new THREE.Group();
    group.position.set(-1.95, 0, -0.35);

    const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 1.05), flatMat(0xf5d6bd));
    base.position.y = 0.55;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.14, 1.25), flatMat(0xffffff));
    top.position.y = 1.14;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    const regBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.48), flatMat(0xa8e0c9));
    regBase.position.set(-0.75, 1.38, -0.05);
    regBase.castShadow = true;
    group.add(regBase);
    const regScreen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.08), flatMat(0x526b62));
    regScreen.position.set(-0.75, 1.66, -0.18);
    group.add(regScreen);

    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      flatMat(0xffd369, 0.3)
    );
    bell.position.set(0.95, 1.21, 0.22);
    group.add(bell);

    this.scene.add(group);
  }

  _buildGroomingTable() {
    const group = new THREE.Group();
    group.position.set(0.0, 0, 1.55);

    const legMat = flatMat(0xffffff, 0.7);
    const legPos = [
      [-0.95, 0.55, -0.58],
      [0.95, 0.55, -0.58],
      [-0.95, 0.55, 0.58],
      [0.95, 0.55, 0.58],
    ];
    legPos.forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 1.1, 7), legMat);
      leg.position.set(x, y, z);
      leg.castShadow = true;
      group.add(leg);
    });

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 1.55), flatMat(0xfff5eb));
    top.position.y = 1.12;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    const mat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 1.2), flatMat(0xb5e8d5));
    mat.position.y = 1.21;
    mat.receiveShadow = true;
    group.add(mat);

    // Bright cyan/turquoise rounded plush cushion pad (matching Image 2!)
    const padRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.88, 0.16, 24),
      flatMat(0xf5e6cf, 0.85)
    );
    padRim.position.y = 1.28;
    padRim.castShadow = true;
    padRim.receiveShadow = true;
    group.add(padRim);

    const padTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.84, 0.12, 24),
      flatMat(0x1ac8eb, 0.55)
    );
    padTop.position.y = 1.36;
    padTop.castShadow = true;
    padTop.receiveShadow = true;
    group.add(padTop);

    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.55), flatMat(0xffc9b5));
    towel.position.set(-0.92, 1.27, -0.35);
    towel.rotation.y = 0.2;
    group.add(towel);

    this.scene.add(group);
  }

  _buildCatPens() {
    // Open-front Display Cat Shelf facing directly toward the player — zero front posts blocking cats!
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(2.9, 0, -0.35);
    shelfGroup.rotation.y = -0.14;
    const woodMat = flatMat(0xd4a47a, 0.8);
    const woodDarkMat = flatMat(0xb07f55, 0.85);
    const backPanelMat = flatMat(0xfff6ea, 0.9); // bright cream backdrop so ALL 8 cats pop clearly!

    // Bright cream backdrop panel behind the shelf
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.55, 0.12), backPanelMat);
    backPanel.position.set(0, 1.28, -0.58);
    backPanel.receiveShadow = true;
    shelfGroup.add(backPanel);

    // Back-only support posts (NO front posts blocking the view of the cats!)
    [-1.82, 1.82].forEach((xOff) => {
      const postB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.18), woodDarkMat);
      postB.position.set(xOff, 1.3, -0.52);
      postB.castShadow = true;
      shelfGroup.add(postB);
    });

    // Lower wide wooden shelf plank (2 cats side by side)
    const lowerPlank = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.22), woodMat);
    lowerPlank.position.set(0, 0.42, 0);
    lowerPlank.castShadow = true;
    lowerPlank.receiveShadow = true;
    shelfGroup.add(lowerPlank);

    // Upper wide wooden shelf plank (1 base + 1 unlockable 4th cat)
    const upperPlank = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.22), woodMat);
    upperPlank.position.set(0, 1.66, 0);
    upperPlank.castShadow = true;
    upperPlank.receiveShadow = true;
    shelfGroup.add(upperPlank);

    // Soft cream top awning + warm shelf display light so dark/black cats shine clearly!
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.12, 1.36), flatMat(0xffe7cf));
    topBar.position.set(0, 2.56, 0.04);
    shelfGroup.add(topBar);

    const shelfLight = new THREE.PointLight(0xfff6e0, 1.15, 7.5);
    shelfLight.position.set(0, 2.25, 0.9);
    shelfGroup.add(shelfLight);

    this.scene.add(shelfGroup);
    shelfGroup.updateMatrixWorld(true);

    const localSlots = [
      new THREE.Vector3(-0.92, 0.49, 0.06),
      new THREE.Vector3(0.92, 0.49, 0.06),
      new THREE.Vector3(-0.92, 1.73, 0.06),
      new THREE.Vector3(0.92, 1.73, 0.06),
    ];
    const cushionColors = [0xffcfd2, 0xffe8a3, 0xc1edd9, 0xdccff7];

    localSlots.forEach((lpos, idx) => {
      const pen = new THREE.Group();
      pen.position.copy(lpos);

      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.6, 0.14, 18),
        flatMat(0xdca87e)
      );
      rim.position.y = 0.07;
      rim.castShadow = true;
      rim.receiveShadow = true;
      pen.add(rim);

      const cushion = new THREE.Mesh(
        new THREE.CylinderGeometry(0.49, 0.52, 0.12, 18),
        flatMat(cushionColors[idx % cushionColors.length])
      );
      cushion.position.y = 0.13;
      cushion.receiveShadow = true;
      pen.add(cushion);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.66, 0.055, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd166 })
      );
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 0.05;
      ring.visible = false;
      pen.add(ring);

      pen.visible = idx < 3;
      shelfGroup.add(pen);

      const worldAnchor = lpos.clone().add(new THREE.Vector3(0, 0.18, 0));
      shelfGroup.localToWorld(worldAnchor);

      this.penSlots.push({
        index: idx,
        group: pen,
        ring,
        cat: null,
        breedId: null,
        respawnTimer: 0,
        catAnchor: worldAnchor,
        unlocked: idx < 3,
      });
    });
  }

  _buildDecor() {
    // Garden Flowers upgrade
    const plantSpots = [
      new THREE.Vector3(-4.0, 0, 1.4),
      new THREE.Vector3(0.45, 0, -2.55),
      new THREE.Vector3(4.2, 0, -2.4),
    ];
    plantSpots.forEach((pos) => {
      const plant = new THREE.Group();
      plant.position.copy(pos);

      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.44, 8), flatMat(0xd98a6c));
      pot.position.y = 0.22;
      pot.castShadow = true;
      plant.add(pot);

      const foliage1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), flatMat(0x63ad6d));
      foliage1.position.set(0, 0.68, 0);
      foliage1.castShadow = true;
      plant.add(foliage1);

      const bloom1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), flatMat(0xff9cb4));
      bloom1.position.set(0.16, 0.92, 0.14);
      plant.add(bloom1);

      const bloom2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6), flatMat(0xffe07d));
      bloom2.position.set(-0.18, 0.86, 0.18);
      plant.add(bloom2);

      this.decorPlants.add(plant);
    });
    this.decorPlants.visible = false;
    this.scene.add(this.decorPlants);

    // Cozy Patio Mat upgrade
    const rugGroup = new THREE.Group();
    const rugOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.35, 0.035, 24),
      flatMat(0xf8cad4, 0.98)
    );
    rugOuter.position.set(0.2, 0.02, 1.0);
    rugOuter.receiveShadow = true;
    rugGroup.add(rugOuter);

    const rugInner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 0.04, 24),
      flatMat(0xfff1dc, 0.98)
    );
    rugInner.position.set(0.2, 0.022, 1.0);
    rugInner.receiveShadow = true;
    rugGroup.add(rugInner);

    rugGroup.visible = false;
    this.decorRug = rugGroup;
    this.scene.add(rugGroup);
  }

  applyUpgrades(upgrades) {
    this.decorPlants.visible = (upgrades.decorPlant || 0) > 0;
    this.decorRug.visible = (upgrades.decorRug || 0) > 0;

    const extraUnlocked = (upgrades.extraPen || 0) > 0;
    if (this.penSlots[3]) {
      this.penSlots[3].unlocked = extraUnlocked;
      this.penSlots[3].group.visible = extraUnlocked;
    }
  }

  setCameraMode(mode) {
    this.mode = mode;
    this._updateCameraTargets();
  }

  setCameraPivot(nx, ny) {
    this.pivotX = nx;
    this.pivotY = ny;
  }

  _updateCameraTargets() {
    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.9;

    if (this.mode === 'groom') {
      if (isPortrait) {
        this.camPosTarget.set(0.0, 2.55, 5.1);
        this.camLookTarget.set(0.0, 1.92, 1.25);
      } else {
        this.camPosTarget.set(0.0, 2.38, 4.45);
        this.camLookTarget.set(0.0, 1.92, 1.25);
      }
    } else {
      if (isPortrait) {
        this.camPosTarget.set(0.85, 5.2, 13.4);
        this.camLookTarget.set(0.75, 1.15, -0.35);
      } else {
        this.camPosTarget.set(0.75, 3.85, 10.2);
        this.camLookTarget.set(0.75, 1.15, -0.35);
      }
    }
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = Math.max(0.4, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this._updateCameraTargets();
  }

  spawnParticles(worldPos, colorHex, count = 8, speed = 1.6, scale = 1.0) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this._particleGeo, mat);
      mesh.position.copy(worldPos);
      mesh.scale.setScalar((0.7 + Math.random() * 0.7) * scale);
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.4 + Math.random() * 0.9;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed * spread,
          (0.8 + Math.random() * 1.1) * speed,
          Math.sin(angle) * speed * spread
        ),
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  }

  update(dt, time) {
    const px = this.mode === 'overview' ? this.pivotX * 0.32 : this.pivotX * 0.08;
    const py = this.mode === 'overview' ? this.pivotY * 0.16 : 0;
    // Cozy realistic camera breathing sway
    const idleSwayX = Math.sin(time * 0.55) * 0.06;
    const idleSwayY = Math.cos(time * 0.42) * 0.03;

    const desiredPos = this.camPosTarget.clone().add(new THREE.Vector3(px + idleSwayX, py + idleSwayY, 0));
    const lerpSpeed = 1 - Math.exp(-dt * 4.5);
    this.camPosCurrent.lerp(desiredPos, lerpSpeed);
    this.camLookCurrent.lerp(this.camLookTarget, lerpSpeed);

    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    // Gentle cloud drift
    this.clouds.forEach((c) => {
      c.group.position.x = c.baseX + Math.sin(time * c.speed) * 1.8;
    });

    // Pulse highlighted pen rings
    this.penSlots.forEach((slot) => {
      if (slot.ring.visible) {
        const s = 1 + Math.sin(time * 6) * 0.06;
        slot.ring.scale.set(s, s, 1);
      }
    });

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 2.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = p.life / p.maxLife;
      p.mesh.material.opacity = Math.max(0, t);
      p.mesh.scale.multiplyScalar(0.985);
    }
  }

  projectToScreen(worldPos) {
    const v = worldPos.clone().project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      visible: v.z < 1,
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
