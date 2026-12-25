import * as THREE from 'three';
import { PlayablesSDK } from './sdk.js';
import {
  CAT_BREEDS,
  CUSTOMER_ARCHETYPES,
  UPGRADE_DEFS,
  createDefaultState,
  mergeSavedState,
  getUpgradeCost,
  getBreedById,
} from './gameState.js';
import { sound } from './audio.js';
import {
  createCatModel,
  attachGroomingMess,
  clearGroomingMess,
  updateCatAnimation,
  createCustomerModel,
  updateCustomerWalk,
  createToolModels,
} from './models.js';
import { CozyShopScene } from './scene.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 26;
const GROOM_TIME_BONUS_MAX = 32; // seconds

class CozyCatShopGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.shopScene = new CozyShopScene(this.canvas);
    this.tools = createToolModels();
    Object.values(this.tools).forEach((t) => this.shopScene.scene.add(t));

    this.state = createDefaultState();
    this.started = false;
    this.paused = false;
    this.shopOpen = false;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    // Raycasting & pointer tracking
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();
    this.pointerDown = false;
    this.isTouch = false;
    this.groomPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1.65);
    this.toolWorldPos = new THREE.Vector3(0, 2.1, 2.0);
    this.prevToolX = 0;
    this.toolTilt = 0;
    this.lastScrubPos = new THREE.Vector3();

    // Active customer & phase
    // phases: 'idle' | 'walk_in' | 'groom' | 'adopt' | 'celebrate' | 'walk_out'
    this.phase = 'idle';
    this.phaseTimer = 0;
    this.customer = null;
    this.groomCat = null;
    this.groomStep = 'spray'; // 'spray' | 'dropper' | 'brush' | 'dryer'
    this.groomElapsed = 0;
    this.eyeProgress = [0, 0];
    this.dryerProgress = 0;
    this.pendingNextTimer = 0;
    this.penLabelEls = new Map();

    // DOM refs
    this.el = {
      startOverlay: document.getElementById('start-overlay'),
      playBtn: document.getElementById('play-btn'),
      hud: document.getElementById('hud'),
      coinCount: document.getElementById('coin-count'),
      muteBtn: document.getElementById('mute-btn'),
      muteIcon: document.getElementById('mute-icon'),
      shopBtn: document.getElementById('shop-btn'),
      shopModal: document.getElementById('shop-modal'),
      closeShopBtn: document.getElementById('close-shop-btn'),
      upgradesList: document.getElementById('upgrades-list'),
      pauseOverlay: document.getElementById('pause-overlay'),
      resumeBtn: document.getElementById('resume-btn'),
      groomingUI: document.getElementById('grooming-ui'),
      groomStepIcon: document.getElementById('groom-step-icon'),
      groomStepText: document.getElementById('groom-step-text'),
      groomTimerFill: document.getElementById('groom-timer-fill'),
      toolSpray: document.getElementById('tool-spray'),
      toolDropper: document.getElementById('tool-dropper'),
      toolBrush: document.getElementById('tool-brush'),
      toolDryer: document.getElementById('tool-dryer'),
      thoughtBubble: document.getElementById('thought-bubble'),
      thoughtContent: document.getElementById('thought-content'),
      eyeProgressLeft: document.getElementById('eye-progress-left'),
      eyeRingFillLeft: document.getElementById('eye-ring-fill-left'),
      eyeProgressRight: document.getElementById('eye-progress-right'),
      eyeRingFillRight: document.getElementById('eye-ring-fill-right'),
      penLabels: document.getElementById('pen-labels'),
      floatingFX: document.getElementById('floating-fx'),
      adoptionBadge: document.getElementById('adoption-badge'),
      adoptionDot: document.getElementById('adoption-dot'),
      adoptionLabel: document.getElementById('adoption-label'),
      resultToast: document.getElementById('result-toast'),
      resultStars: document.getElementById('result-stars'),
      resultCoins: document.getElementById('result-coins'),
    };

    this._init();
  }

  async _init() {
    PlayablesSDK.init();
    const saved = await PlayablesSDK.loadData();
    if (saved) {
      this.state = mergeSavedState(saved);
    }

    sound.setMuted(PlayablesSDK.isMuted());
    this._updateMuteIcon();

    this.shopScene.applyUpgrades(this.state.upgrades);
    this._populateAllPens(true);
    this._updateHUD();
    this._renderUpgrades();
    this._bindEvents();

    // Render first frame immediately for Playables firstFrameReady
    this.shopScene.render();
    PlayablesSDK.firstFrameReady();

    this._animate();
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.shopScene.resize());

    // Tab backgrounding pause/resume
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._setPaused(true);
      } else if (this.started && !PlayablesSDK.isPaused()) {
        this._setPaused(false);
      }
    });

    PlayablesSDK.onPause(() => this._setPaused(true));
    PlayablesSDK.onResume(() => {
      if (this.started && !document.hidden) this._setPaused(false);
    });
    PlayablesSDK.onAudioChange((muted) => {
      sound.setMuted(muted);
      this._updateMuteIcon();
    });

    this.el.playBtn.addEventListener('click', () => {
      sound.unlock();
      sound.playPop(620);
      this.started = true;
      this.el.startOverlay.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      PlayablesSDK.gameReady();
      this._spawnNextCustomer();
    });

    this.el.resumeBtn.addEventListener('click', () => {
      sound.unlock();
      sound.playPop(540);
      PlayablesSDK.setPaused(false);
      this._setPaused(false);
    });

    this.el.muteBtn.addEventListener('click', () => {
      sound.unlock();
      const muted = PlayablesSDK.toggleMute();
      sound.setMuted(muted);
      this._updateMuteIcon();
      if (!muted) sound.playPop(580);
    });

    this.el.shopBtn.addEventListener('click', () => {
      sound.unlock();
      sound.playPop(520);
      this.shopOpen = true;
      this._renderUpgrades();
      this.el.shopModal.classList.remove('hidden');
    });

    this.el.closeShopBtn.addEventListener('click', () => {
      sound.playPop(420);
      this.shopOpen = false;
      this.el.shopModal.classList.add('hidden');
    });

    this.el.shopModal.addEventListener('click', (e) => {
      if (e.target === this.el.shopModal) {
        this.shopOpen = false;
        this.el.shopModal.classList.add('hidden');
      }
    });

    // Tool dock buttons (auto-advance guides player, clicking also lets user focus current step)
    [this.el.toolSpray, this.el.toolDropper, this.el.toolBrush, this.el.toolDryer].forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.unlock();
        if (this.phase !== 'groom') return;
        const tool = btn.dataset.tool;
        if (tool === this.groomStep) {
          sound.playPop(640);
          this._pulseToolHint();
        }
      });
    });

    // Pointer events for mouse & touch
    this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', () => this._onPointerUp());
    window.addEventListener('pointercancel', () => this._onPointerUp());
    this.canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('orientationchange', () => setTimeout(() => this.shopScene.resize(), 180));
  }

  _setPaused(paused) {
    this.paused = paused;
    if (paused) {
      sound.suspend();
      this.el.pauseOverlay.classList.remove('hidden');
    } else {
      sound.resume();
      this.el.pauseOverlay.classList.add('hidden');
      this.clock.getDelta();
    }
  }

  _updateMuteIcon() {
    this.el.muteIcon.textContent = PlayablesSDK.isMuted() ? '🔇' : '🔊';
  }

  _updateHUD() {
    this.el.coinCount.textContent = Math.floor(this.state.coins);
  }

  _save() {
    PlayablesSDK.saveData(this.state);
    PlayablesSDK.sendScore(this.state.totalEarned);
  }

  _renderUpgrades() {
    this.el.upgradesList.innerHTML = '';
    UPGRADE_DEFS.forEach((def) => {
      const level = this.state.upgrades[def.id] || 0;
      const isMax = !def.repeatable && level >= def.maxLevel;
      const cost = getUpgradeCost(def, this.state);

      const item = document.createElement('div');
      item.className = 'upgrade-item';

      const levelText =
        def.maxLevel > 1
          ? `Lv ${level}/${def.maxLevel}`
          : level > 0
          ? 'Owned'
          : '';

      item.innerHTML = `
        <div class="upgrade-meta">
          <div class="upgrade-icon">${def.icon}</div>
          <div class="upgrade-text">
            <div class="upgrade-name">${def.name} ${levelText ? `<small style="color:#8c6a5a">(${levelText})</small>` : ''}</div>
            <div class="upgrade-desc">${def.desc}</div>
          </div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `upgrade-buy-btn${isMax ? ' owned' : ''}`;
      if (isMax) {
        btn.textContent = '✓ Max';
        btn.disabled = true;
      } else {
        btn.textContent = `🪙 ${cost}`;
        btn.disabled = this.state.coins < cost;
        btn.addEventListener('click', () => this._buyUpgrade(def));
      }

      item.appendChild(btn);
      this.el.upgradesList.appendChild(item);
    });
  }

  _buyUpgrade(def) {
    sound.unlock();
    const level = this.state.upgrades[def.id] || 0;
    const isMax = !def.repeatable && level >= def.maxLevel;
    const cost = getUpgradeCost(def, this.state);
    if (isMax || this.state.coins < cost) return;

    this.state.coins -= cost;
    this.state.upgrades[def.id] = level + 1;
    sound.playSuccess();

    this.shopScene.applyUpgrades(this.state.upgrades);
    if (def.id === 'extraPen') {
      this._populateAllPens(false);
    }

    this._updateHUD();
    this._renderUpgrades();
    this._save();
  }

  _populateAllPens(initial = false) {
    const activeBreeds = this.shopScene.penSlots
      .filter((s) => s.cat)
      .map((s) => s.breedId);

    this.shopScene.penSlots.forEach((slot, idx) => {
      if (!slot.unlocked || slot.cat) return;
      // Pick a distinct breed if possible
      const available = CAT_BREEDS.filter((b) => !activeBreeds.includes(b.id));
      const pool = available.length > 0 ? available : CAT_BREEDS;
      const breed = initial ? CAT_BREEDS[idx % CAT_BREEDS.length] : pool[Math.floor(Math.random() * pool.length)];
      this._spawnCatInPen(slot, breed);
      activeBreeds.push(breed.id);
    });
  }

  _spawnCatInPen(slot, breed) {
    if (slot.cat) {
      this.shopScene.scene.remove(slot.cat);
    }
    const cat = createCatModel(breed, { mood: 'happy' });
    cat.position.copy(slot.catAnchor);
    cat.rotation.y = -0.14; // face directly out of the open-front shelf toward you!
    cat.scale.setScalar(0.64);
    cat.userData.penIndex = slot.index;
    this.shopScene.scene.add(cat);
    slot.cat = cat;
    slot.breedId = breed.id;
    slot.respawnTimer = 0;

    // Create/refresh label element
    let tag = this.penLabelEls.get(slot.index);
    if (!tag) {
      tag = document.createElement('div');
      tag.className = 'pen-tag';
      this.el.penLabels.appendChild(tag);
      this.penLabelEls.set(slot.index, tag);
    }
    tag.textContent = `${breed.emoji} ${breed.name.split(' ')[0]}`;
  }

  _pickCustomerType() {
    const type = this.state.nextType;
    this.state.nextType = type === 'groom' ? 'adopt' : 'groom';
    // Only give 'adopt' if at least one pen has a cat
    if (type === 'adopt' && !this.shopScene.penSlots.some((s) => s.unlocked && s.cat)) {
      return 'groom';
    }
    return type;
  }

  _spawnNextCustomer() {
    if (this.customer?.mesh) {
      this.shopScene.scene.remove(this.customer.mesh);
    }
    const archetype =
      CUSTOMER_ARCHETYPES[this.state.customersServed % CUSTOMER_ARCHETYPES.length];
    const type = this._pickCustomerType();

    let wantedBreed = null;
    if (type === 'adopt') {
      const filled = this.shopScene.penSlots.filter((s) => s.unlocked && s.cat);
      const pick = filled[Math.floor(Math.random() * filled.length)];
      wantedBreed = getBreedById(pick.breedId);
    } else {
      wantedBreed = CAT_BREEDS[Math.floor(Math.random() * CAT_BREEDS.length)];
    }

    const mesh = createCustomerModel(archetype);
    mesh.position.copy(this.shopScene.anchors.customerEntry);
    mesh.rotation.y = Math.PI * 0.25;
    this.shopScene.scene.add(mesh);

    this.customer = {
      type,
      archetype,
      wantedBreed,
      mesh,
      walkT: 0,
    };

    this.phase = 'walk_in';
    this._hideAllModeUI();
  }

  _hideAllModeUI() {
    this.el.groomingUI.classList.add('hidden');
    this.el.adoptionBadge.classList.add('hidden');
    this.el.thoughtBubble.classList.add('hidden');
    this.el.eyeProgressLeft.classList.add('hidden');
    this.el.eyeProgressRight.classList.add('hidden');
    this.tools.spray.visible = false;
    this.tools.dropper.visible = false;
    this.tools.brush.visible = false;
    this.tools.dryer.visible = false;
    this.tools.carrier.visible = false;
    this.shopScene.penSlots.forEach((s) => (s.ring.visible = false));
  }

  _startCustomerInteraction() {
    if (!this.customer) return;

    if (this.customer.type === 'groom') {
      this.phase = 'groom';
      this.groomElapsed = 0;
      this.eyeProgress = [0, 0];
      this.dryerProgress = 0;
      this.groomStep = 'spray';

      // Put messy cat on the grooming table
      if (this.groomCat) {
        this.shopScene.scene.remove(this.groomCat);
      }
      this.groomCat = createCatModel(this.customer.wantedBreed, { mood: 'grumpy' });
      this.groomCat.position.copy(this.shopScene.anchors.groomTableTop);
      this.groomCat.scale.setScalar(0.82); // cute small kitten size on cyan pad!
      attachGroomingMess(this.groomCat, 6, 6); // 6 mud+leaves & 6 flies for ~25-30s realistic care
      this.shopScene.scene.add(this.groomCat);

      // Stand customer right behind grooming table watching warmly (like Image 2!)
      this.customer.mesh.position.copy(this.shopScene.anchors.groomCustomerSpot);
      this.customer.mesh.rotation.y = 0.25;
      if (this.customer.mesh.userData.carryCrate) {
        this.customer.mesh.userData.carryCrate.visible = false;
      }

      sound.playMeow(false);
      this.shopScene.setCameraMode('groom');
      this.el.groomingUI.classList.remove('hidden');
      this._updateToolDock();
      this._showThought('🛁', 'Groom!');
    } else {
      this.phase = 'adopt';
      this.shopScene.setCameraMode('overview');
      const b = this.customer.wantedBreed;
      this._showThought(
        `<span class="thought-cat-swatch" style="background:${b.swatch}">${b.emoji}</span>`,
        ''
      );
      this.el.adoptionDot.style.background = b.swatch;
      this.el.adoptionLabel.textContent = `Tap ${b.name}`;
      this.el.adoptionBadge.classList.remove('hidden');
      this.tools.carrier.position.copy(this.shopScene.anchors.carrierSpot);
      this.tools.carrier.visible = true;

      // Highlight matching pen rings
      this.shopScene.penSlots.forEach((slot) => {
        slot.ring.visible = Boolean(slot.unlocked && slot.cat && slot.breedId === b.id);
      });
    }
  }

  _showThought(iconHTML, label) {
    this.el.thoughtContent.innerHTML = label ? `<span>${iconHTML}</span><span>${label}</span>` : iconHTML;
    this.el.thoughtBubble.classList.remove('hidden');
  }

  _updateToolDock() {
    const order = ['spray', 'dropper', 'brush', 'dryer'];
    const curIdx = order.indexOf(this.groomStep);
    const map = {
      spray: this.el.toolSpray,
      dropper: this.el.toolDropper,
      brush: this.el.toolBrush,
      dryer: this.el.toolDryer,
    };

    order.forEach((key, idx) => {
      const btn = map[key];
      btn.classList.toggle('active', idx === curIdx);
      btn.classList.toggle('done', idx < curIdx);
      btn.classList.toggle('locked', idx > curIdx);
    });

    if (!this.groomCat) return;
    const st = this.groomCat.userData.catState;
    if (this.groomStep === 'spray') {
      const total = st.pests.length;
      const done = st.pests.filter((f) => !f.userData.alive).length;
      this.el.groomStepIcon.textContent = '🧴';
      this.el.groomStepText.textContent = `${done} / ${total}`;
      this.el.eyeProgressLeft.classList.add('hidden');
      this.el.eyeProgressRight.classList.add('hidden');
    } else if (this.groomStep === 'dropper') {
      const avg = Math.round(((this.eyeProgress[0] + this.eyeProgress[1]) / 2) * 100);
      this.el.groomStepIcon.textContent = '💧';
      this.el.groomStepText.textContent = `${avg}%`;
      this.el.eyeProgressLeft.classList.toggle('hidden', this.eyeProgress[0] >= 1);
      this.el.eyeProgressRight.classList.toggle('hidden', this.eyeProgress[1] >= 1);
      this.el.eyeRingFillLeft.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - this.eyeProgress[0])}`;
      this.el.eyeRingFillRight.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - this.eyeProgress[1])}`;
    } else if (this.groomStep === 'brush') {
      const total = st.dirtPatches.length;
      const done = st.dirtPatches.filter((p) => p.userData.progress >= 1).length;
      this.el.groomStepIcon.textContent = '🪮';
      this.el.groomStepText.textContent = `${done} / ${total}`;
      this.el.eyeProgressLeft.classList.add('hidden');
      this.el.eyeProgressRight.classList.add('hidden');
    } else {
      this.el.groomStepIcon.textContent = '💨';
      this.el.groomStepText.textContent = `${Math.round(this.dryerProgress * 100)}%`;
      this.el.eyeProgressLeft.classList.add('hidden');
      this.el.eyeProgressRight.classList.add('hidden');
    }

    this.tools.spray.visible = this.groomStep === 'spray' && this.pointerDown;
    this.tools.dropper.visible = this.groomStep === 'dropper' && this.pointerDown;
    this.tools.brush.visible = this.groomStep === 'brush' && this.pointerDown;
    this.tools.dryer.visible = this.groomStep === 'dryer' && this.pointerDown;
  }

  _pulseToolHint() {
    this.shopScene.spawnParticles(
      this.shopScene.anchors.groomTableTop.clone().add(new THREE.Vector3(0, 0.9, 0)),
      0xffe28a,
      8,
      1.2,
      0.9
    );
  }

  _onPointerDown(e) {
    if (!this.started || this.paused || this.shopOpen) return;
    sound.unlock();
    this.isTouch = e.pointerType === 'touch';
    this._updatePointerNDC(e);
    this.pointerDown = true;

    if (this.phase === 'groom') {
      this._updateToolWorldPos();
      this.prevToolX = this.toolWorldPos.x;
      this.lastScrubPos.copy(this.toolWorldPos);
      this._applyGroomTool(0.1, true);
      this._updateToolDock();
    } else if (this.phase === 'adopt') {
      this._tryAdoptPen();
    }
  }

  _onPointerMove(e) {
    this.isTouch = e.pointerType === 'touch';
    this._updatePointerNDC(e);
    this.shopScene.setCameraPivot(this.pointerNDC.x, this.pointerNDC.y);

    if (!this.pointerDown || this.paused || this.shopOpen) return;
    if (this.phase === 'groom') {
      this._updateToolWorldPos();
      this._applyGroomTool(0.055, false);
    }
  }

  _onPointerUp() {
    this.pointerDown = false;
    this.tools.spray.visible = false;
    this.tools.dropper.visible = false;
    this.tools.brush.visible = false;
    this.tools.dryer.visible = false;
  }

  _updatePointerNDC(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    // Small upward offset on touch so thumb doesn't block the cat underneath
    const yOffsetPx = this.isTouch && this.phase === 'groom' ? 48 : 0;
    this.pointerNDC.y = -((e.clientY - yOffsetPx - rect.top) / rect.height) * 2 + 1;
  }

  _updateToolWorldPos() {
    this.raycaster.setFromCamera(this.pointerNDC, this.shopScene.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groomPlane, hit)) {
      this.toolWorldPos.copy(hit);
    }
    const velX = this.toolWorldPos.x - this.prevToolX;
    this.prevToolX = this.toolWorldPos.x;
    this.toolTilt += (Math.max(-0.55, Math.min(0.55, -velX * 3.8)) - this.toolTilt) * 0.25;

    const activeTool =
      this.groomStep === 'spray'
        ? this.tools.spray
        : this.groomStep === 'dropper'
        ? this.tools.dropper
        : this.groomStep === 'brush'
        ? this.tools.brush
        : this.tools.dryer;

    activeTool.position.copy(this.toolWorldPos);
    activeTool.position.y += this.groomStep === 'brush' ? 0.08 : 0.14;
    activeTool.position.z += 0.28;

    if (this.groomStep === 'spray') {
      activeTool.rotation.z = 0.22 + this.toolTilt * 0.5;
      if (activeTool.userData.trigger) {
        activeTool.userData.trigger.rotation.z = this.pointerDown ? -0.18 : 0.28;
      }
    } else if (this.groomStep === 'dropper') {
      activeTool.rotation.z = 0.34 + this.toolTilt * 0.35;
      if (activeTool.userData.bulb) {
        const sq = this.pointerDown ? 0.85 + Math.sin(this.elapsed * 18) * 0.12 : 1.0;
        activeTool.userData.bulb.scale.set(0.95 / sq, 1.32 * sq, 0.95 / sq);
      }
    } else if (this.groomStep === 'brush') {
      activeTool.rotation.z = this.toolTilt * 0.9;
    } else {
      activeTool.rotation.z = -0.12 + this.toolTilt * 0.55;
    }
  }

  _applyGroomTool(dt, isTap) {
    if (!this.groomCat) return;
    const st = this.groomCat.userData.catState;
    const ray = this.raycaster.ray;
    const sprayBonus = 1 + (this.state.upgrades.sprayRadius || 0) * 0.32;
    const brushBonus = 1 + (this.state.upgrades.brushSpeed || 0) * 0.4;

    if (this.groomStep === 'spray') {
      sound.playSpray();
      st.recoil = Math.max(st.recoil || 0, 0.35);
      // Cone of soft white/mint mist particles
      this.shopScene.spawnParticles(this.toolWorldPos, 0xc7f9eb, 2, 1.4, 0.9);
      this.shopScene.spawnParticles(this.toolWorldPos, 0xffffff, 1, 1.1, 0.7);

      let remaining = 0;
      const hitRadius = 0.62 * sprayBonus;
      st.pests.forEach((fly) => {
        if (!fly.userData.alive) return;
        const flyWorld = new THREE.Vector3();
        fly.getWorldPosition(flyWorld);
        if (ray.distanceToPoint(flyWorld) < hitRadius || flyWorld.distanceTo(this.toolWorldPos) < hitRadius * 1.05) {
          fly.userData.hp = (fly.userData.hp ?? 1) - dt * 0.95; // ~1.05s steady spray per fly
          if (fly.userData.bodyMesh) {
            fly.userData.bodyMesh.material.color.setHex(fly.userData.hp < 0.4 ? 0xffffff : 0x2a2626);
          }
          if (fly.userData.hp <= 0) {
            fly.userData.alive = false;
            fly.userData.dying = true;
            fly.userData.dieTimer = 0;
            this.shopScene.spawnParticles(flyWorld, 0xffffff, 9, 1.9, 0.95);
            sound.playPop(780);
            this._spawnFloatPop(flyWorld, '✨');
          } else {
            remaining++;
          }
        } else {
          remaining++;
        }
      });

      this._updateToolDock();
      if (remaining === 0) {
        this.groomStep = 'dropper';
        st.mood = 'watery';
        sound.playChime();
        this._updateToolDock();
      }
    } else if (this.groomStep === 'dropper') {
      // Generous per-eye hitboxes (left = 0, right = 1)
      let bothDone = true;
      [0, 1].forEach((idx) => {
        if (this.eyeProgress[idx] >= 1) return;
        bothDone = false;
        const eyeWorld = new THREE.Vector3();
        st.eyesOpen[idx].getWorldPosition(eyeWorld);
        const dist = ray.distanceToPoint(eyeWorld);
        if (dist < 0.7 || eyeWorld.distanceTo(this.toolWorldPos) < 0.8) {
          sound.playDropper();
          this.eyeProgress[idx] = Math.min(1, this.eyeProgress[idx] + dt * 0.31); // ~3.2s per eye, fades red -> healthy!
          if (st.eyeHeal) st.eyeHeal[idx] = this.eyeProgress[idx];
          if (Math.random() < 0.35) {
            this.shopScene.spawnParticles(eyeWorld.clone().add(new THREE.Vector3(0, 0.22, 0.08)), 0x67d0ff, 2, 0.9, 0.7);
          }
          if (this.eyeProgress[idx] >= 1) {
            st.eyesClean[idx] = true;
            st.eyeDrops[idx].visible = false;
            this.shopScene.spawnParticles(eyeWorld, 0xffe67d, 8, 1.9, 0.95);
            sound.playPop(920);
          }
        }
      });

      this._updateToolDock();
      if (this.eyeProgress[0] >= 1 && this.eyeProgress[1] >= 1) {
        st.mood = 'neutral';
        sound.playTwinkle();
        this.groomStep = 'brush';
        this._updateToolDock();
      }
    } else if (this.groomStep === 'brush') {
      const moveDist = this.toolWorldPos.distanceTo(this.lastScrubPos);
      this.lastScrubPos.copy(this.toolWorldPos);
      // Relaxed, realistic ~9-10s back-and-forth scrubbing across 6 mud & leaf patches
      const scrubPower = (isTap ? 0.06 : Math.max(0.018, moveDist * 0.32)) * brushBonus;
      if (moveDist > 0.015 || isTap) {
        sound.playScrub();
        st.recoil = Math.max(st.recoil || 0, 0.18);
      }

      let remaining = 0;
      st.dirtPatches.forEach((patch) => {
        if (patch.userData.progress >= 1) return;
        const pWorld = new THREE.Vector3();
        patch.getWorldPosition(pWorld);
        if (ray.distanceToPoint(pWorld) < 0.78 || pWorld.distanceTo(this.toolWorldPos) < 0.85) {
          patch.userData.progress = Math.min(1, patch.userData.progress + scrubPower);
          const left = 1 - patch.userData.progress;
          patch.scale.copy(patch.userData.baseScale).multiplyScalar(Math.max(0.01, left));
          if (Math.random() < 0.55) {
            const pColor = patch.userData.isLeaf ? 0x73b052 : 0x9c6d49;
            this.shopScene.spawnParticles(pWorld, pColor, 2, 1.35, 0.72);
          }
          if (patch.userData.progress >= 1) {
            patch.visible = false;
            this.shopScene.spawnParticles(pWorld, 0xffe896, 8, 1.7, 0.9);
            sound.playPop(820);
          }
        }
        if (patch.userData.progress < 1) remaining++;
      });

      this._updateToolDock();
      if (remaining === 0) {
        sound.playSparkleArpeggio();
        this.groomStep = 'dryer';
        this.dryerProgress = 0;
        st.mood = 'happy';
        this._updateToolDock();
      }
    } else if (this.groomStep === 'dryer') {
      const catCenter = new THREE.Vector3();
      st.bodyGroup.getWorldPosition(catCenter);
      catCenter.y += 0.55;
      if (ray.distanceToPoint(catCenter) < 1.35) {
        sound.playWhoosh();
        this.dryerProgress = Math.min(1, this.dryerProgress + dt * 0.22); // ~4.5s warm fluffy finish!
        st.fluffAmount = this.dryerProgress;
        st.purrShiver = 1;
        if (Math.random() < 0.5) {
          this.shopScene.spawnParticles(catCenter, 0xfff5b8, 2, 1.5, 0.85);
        }
        if (Math.random() < 0.25) {
          this._spawnFloatPop(catCenter.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.4, 0.2)), '💖');
        }
        this._updateToolDock();
        if (this.dryerProgress >= 1) {
          this._finishGrooming();
        }
      }
    }
  }

  _finishGrooming() {
    if (!this.groomCat) return;
    clearGroomingMess(this.groomCat);
    this.groomCat.userData.catState.mood = 'happy';
    sound.playPurr();
    sound.playMeow(true);

    const burstPos = this.shopScene.anchors.groomTableTop.clone().add(new THREE.Vector3(0, 0.85, 0));
    this.shopScene.spawnParticles(burstPos, 0xffe28a, 18, 2.5, 1.15);
    this.shopScene.spawnParticles(burstPos, 0xffa8c5, 10, 2.1, 1.0);

    // Star rating based on speed
    let stars = 3;
    if (this.groomElapsed > GROOM_TIME_BONUS_MAX * 0.72) stars = 2;
    if (this.groomElapsed > GROOM_TIME_BONUS_MAX * 1.15) stars = 1;

    const reward = 30 + stars * 10;
    this._completeCustomer(reward, stars);
  }

  _tryAdoptPen() {
    this.raycaster.setFromCamera(this.pointerNDC, this.shopScene.camera);
    const targets = this.shopScene.penSlots
      .filter((s) => s.unlocked && s.cat)
      .map((s) => s.cat.userData.hitBox);

    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const catRoot = hits[0].object.userData.catRoot;
    const slot = this.shopScene.penSlots[catRoot.userData.penIndex];
    if (!slot || !slot.cat) return;

    if (slot.breedId === this.customer.wantedBreed.id) {
      sound.playMeow(true);
      sound.playSuccess();
      this.shopScene.spawnParticles(
        slot.catAnchor.clone().add(new THREE.Vector3(0, 0.6, 0)),
        0xffe28a,
        20,
        2.4,
        1.1
      );
      this.shopScene.spawnParticles(
        this.shopScene.anchors.carrierSpot.clone().add(new THREE.Vector3(0, 0.5, 0)),
        0x9be7c4,
        12,
        1.8,
        1.0
      );

      // Remove cat from pen and schedule respawn
      this.shopScene.scene.remove(slot.cat);
      slot.cat = null;
      slot.breedId = null;
      slot.respawnTimer = 4.2;
      const tag = this.penLabelEls.get(slot.index);
      if (tag) tag.style.display = 'none';

      const reward = 65;
      this._completeCustomer(reward, 3);
    } else {
      sound.playError();
      this._spawnFloatPop(
        slot.catAnchor.clone().add(new THREE.Vector3(0, 1.15, 0)),
        '❌'
      );
    }
  }

  _completeCustomer(coinsAwarded, stars) {
    this.phase = 'celebrate';
    this.phaseTimer = 1.6;
    this.el.groomingUI.classList.add('hidden');
    this.el.adoptionBadge.classList.add('hidden');
    this.el.eyeProgressLeft.classList.add('hidden');
    this.el.eyeProgressRight.classList.add('hidden');
    this.el.thoughtBubble.classList.add('hidden');
    this.tools.spray.visible = false;
    this.tools.dropper.visible = false;
    this.tools.brush.visible = false;
    this.tools.dryer.visible = false;
    this.tools.carrier.position.copy(this.shopScene.anchors.carrierSpot);
    this.tools.carrier.visible = true;
    this.shopScene.penSlots.forEach((s) => (s.ring.visible = false));
    this.shopScene.setCameraMode('overview');

    this.state.coins += coinsAwarded;
    this.state.totalEarned += coinsAwarded;
    this.state.totalStars += stars;
    this.state.customersServed += 1;

    sound.playCoin();
    this.el.resultStars.textContent = '⭐'.repeat(stars);
    this.el.resultCoins.textContent = `+${coinsAwarded} 🪙`;
    this.el.resultToast.classList.remove('hidden');

    this._updateHUD();
    this._save();
  }

  _spawnFloatPop(worldPos, text) {
    const screen = this.shopScene.projectToScreen(worldPos);
    if (!screen.visible) return;
    const node = document.createElement('div');
    node.className = 'float-pop';
    node.textContent = text;
    node.style.left = `${screen.x}px`;
    node.style.top = `${screen.y}px`;
    this.el.floatingFX.appendChild(node);
    setTimeout(() => node.remove(), 950);
  }

  _updateWorldUI() {
    // Thought bubble position above customer head
    if (this.customer && !this.el.thoughtBubble.classList.contains('hidden')) {
      const p = this.customer.mesh.position.clone().add(new THREE.Vector3(0, 2.25, 0));
      const s = this.shopScene.projectToScreen(p);
      if (s.visible) {
        this.el.thoughtBubble.style.left = `${s.x}px`;
        this.el.thoughtBubble.style.top = `${s.y}px`;
      }
    }

    // Dual eye progress rings anchored directly over cat's left & right eyes
    if (this.phase === 'groom' && this.groomStep === 'dropper' && this.groomCat) {
      const st = this.groomCat.userData.catState;
      const els = [this.el.eyeProgressLeft, this.el.eyeProgressRight];
      [0, 1].forEach((idx) => {
        if (this.eyeProgress[idx] >= 1) {
          els[idx].classList.add('hidden');
          return;
        }
        const eyePos = new THREE.Vector3();
        st.eyesOpen[idx].getWorldPosition(eyePos);
        const s = this.shopScene.projectToScreen(eyePos);
        if (s.visible) {
          els[idx].classList.remove('hidden');
          els[idx].style.left = `${s.x}px`;
          els[idx].style.top = `${s.y}px`;
        }
      });
    }

    // Pen labels (visible in overview/adopt mode)
    const showLabels = this.started && this.phase !== 'groom';
    this.shopScene.penSlots.forEach((slot) => {
      const tag = this.penLabelEls.get(slot.index);
      if (!tag) return;
      if (!showLabels || !slot.unlocked || !slot.cat) {
        tag.style.display = 'none';
        return;
      }
      const p = slot.catAnchor.clone().add(new THREE.Vector3(0, 1.18, 0));
      const s = this.shopScene.projectToScreen(p);
      if (s.visible) {
        tag.style.display = 'block';
        tag.style.left = `${s.x}px`;
        tag.style.top = `${s.y}px`;
        const isMatch =
          this.phase === 'adopt' &&
          this.customer &&
          slot.breedId === this.customer.wantedBreed.id;
        tag.classList.toggle('match', isMatch);
      } else {
        tag.style.display = 'none';
      }
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    if (this.paused) {
      this.shopScene.render();
      return;
    }

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    // Animate cats in pens + handle auto-respawn
    this.shopScene.penSlots.forEach((slot) => {
      if (slot.cat) {
        updateCatAnimation(slot.cat, dt, this.elapsed);
      } else if (slot.unlocked && slot.respawnTimer > 0) {
        slot.respawnTimer -= dt;
        if (slot.respawnTimer <= 0) {
          this._populateAllPens(false);
        }
      }
    });

    if (this.groomCat) {
      const gst = this.groomCat.userData.catState;
      gst.lookX = this.pointerNDC.x;
      gst.lookY = this.pointerNDC.y;
      if (this.groomStep !== 'dryer') {
        gst.purrShiver = Math.max(0, (gst.purrShiver || 0) - dt * 2.5);
      }
      updateCatAnimation(this.groomCat, dt, this.elapsed);
    }

    // Phase updates
    if (this.phase === 'walk_in' && this.customer) {
      this.customer.walkT = Math.min(1, this.customer.walkT + dt * 0.65);
      const ease = 1 - Math.pow(1 - this.customer.walkT, 3);
      this.customer.mesh.position.lerpVectors(
        this.shopScene.anchors.customerEntry,
        this.shopScene.anchors.customerSpot,
        ease
      );
      this.customer.mesh.rotation.y = Math.atan2(
        this.shopScene.anchors.customerSpot.x - this.shopScene.anchors.customerEntry.x,
        this.shopScene.anchors.customerSpot.z - this.shopScene.anchors.customerEntry.z
      );
      updateCustomerWalk(this.customer.mesh, true, this.elapsed);
      if (this.customer.walkT >= 1) {
        updateCustomerWalk(this.customer.mesh, false, this.elapsed);
        this.customer.mesh.rotation.y = 0.2;
        this._startCustomerInteraction();
      }
    } else if (this.phase === 'groom') {
      this.groomElapsed += dt;
      const pct = Math.max(0, 1 - this.groomElapsed / (GROOM_TIME_BONUS_MAX * 1.15));
      this.el.groomTimerFill.style.width = `${pct * 100}%`;
      if (this.customer) updateCustomerWalk(this.customer.mesh, false, this.elapsed);
      if (this.pointerDown && (this.groomStep === 'spray' || this.groomStep === 'dropper' || this.groomStep === 'dryer')) {
        this._applyGroomTool(dt, false);
      }
    } else if (this.phase === 'celebrate') {
      this.phaseTimer -= dt;
      if (this.customer) {
        this.customer.mesh.userData.body.position.y = Math.abs(Math.sin(this.elapsed * 11)) * 0.14;
      }
      if (this.phaseTimer <= 0) {
        this.el.resultToast.classList.add('hidden');
        this.phase = 'walk_out';
        if (this.customer) {
          this.customer.walkT = 0;
          if (this.customer.mesh.userData.carryCrate) {
            this.customer.mesh.userData.carryCrate.visible = true;
          }
        }
        if (this.groomCat) {
          this.shopScene.scene.remove(this.groomCat);
          this.groomCat = null;
        }
        this.tools.carrier.visible = false;
      }
    } else if (this.phase === 'walk_out' && this.customer) {
      this.customer.walkT = Math.min(1, this.customer.walkT + dt * 0.72);
      const ease = this.customer.walkT * this.customer.walkT;
      this.customer.mesh.position.lerpVectors(
        this.shopScene.anchors.groomCustomerSpot,
        this.shopScene.anchors.customerEntry,
        ease
      );
      this.customer.mesh.rotation.y = Math.atan2(
        this.shopScene.anchors.customerEntry.x - this.shopScene.anchors.groomCustomerSpot.x,
        this.shopScene.anchors.customerEntry.z - this.shopScene.anchors.groomCustomerSpot.z
      );
      updateCustomerWalk(this.customer.mesh, true, this.elapsed);
      if (this.customer.walkT >= 1) {
        this.shopScene.scene.remove(this.customer.mesh);
        this.customer = null;
        this.phase = 'idle';
        this.pendingNextTimer = 0.45;
      }
    } else if (this.phase === 'idle' && this.started && this.pendingNextTimer > 0) {
      this.pendingNextTimer -= dt;
      if (this.pendingNextTimer <= 0) {
        this._spawnNextCustomer();
      }
    }

    // Subtle idle breathing for customer waiting at counter
    if (this.customer && (this.phase === 'groom' || this.phase === 'adopt')) {
      this.customer.mesh.userData.body.scale.y =
        this.customer.archetype.scale * (1 + Math.sin(this.elapsed * 2.5) * 0.018);
    }

    this.shopScene.update(dt, this.elapsed);
    this.shopScene.render();
    this._updateWorldUI();
  }
}

new CozyCatShopGame();
