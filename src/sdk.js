/**
 * PlayablesSDK adapter for Cozy Cat Shop 3D.
 * Designed as a clean mock matching the YouTube Playables SDK lifecycle
 * (save/load, score, pause/resume, audio mute state) so it can be swapped
 * for `window.ytgame` later with minimal changes.
 */

const STORAGE_KEY = 'cozy_cat_shop_3d_save_v1';

class PlayablesSDKAdapter {
  constructor() {
    this._muted = false;
    this._paused = false;
    this._pauseListeners = new Set();
    this._resumeListeners = new Set();
    this._audioListeners = new Set();
    this._ready = false;
    this._isYT = typeof window !== 'undefined' && Boolean(window.ytgame && window.ytgame.IN_PLAYABLES_ENV);
  }

  init() {
    if (this._ready) return;
    this._ready = true;

    if (this._isYT && window.ytgame.system) {
      try {
        this._muted = !window.ytgame.system.isAudioEnabled();
        window.ytgame.system.onAudioEnabledChange((enabled) => {
          this._muted = !enabled;
          this._emitAudio();
        });
        window.ytgame.system.onPause(() => this._setPaused(true));
        window.ytgame.system.onResume(() => this._setPaused(false));
      } catch {
        // Fallback to local behavior
      }
    }
  }

  firstFrameReady() {
    if (this._isYT && window.ytgame.game) {
      try {
        window.ytgame.game.firstFrameReady();
      } catch {
        // ignore mock error
      }
    }
  }

  gameReady() {
    if (this._isYT && window.ytgame.game) {
      try {
        window.ytgame.game.gameReady();
      } catch {
        // ignore mock error
      }
    }
  }

  sendScore(score) {
    const safeScore = Math.max(0, Math.floor(Number(score) || 0));
    if (this._isYT && window.ytgame.engagement) {
      try {
        window.ytgame.engagement.sendScore({ value: safeScore });
      } catch {
        // ignore mock error
      }
    }
  }

  async saveData(data) {
    const serialized = JSON.stringify(data);
    if (this._isYT && window.ytgame.game) {
      try {
        await window.ytgame.game.saveData(serialized);
        return true;
      } catch {
        // fallback below
      }
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, serialized);
      return true;
    } catch {
      return false;
    }
  }

  async loadData() {
    if (this._isYT && window.ytgame.game) {
      try {
        const raw = await window.ytgame.game.loadData();
        if (raw) return JSON.parse(raw);
      } catch {
        // fallback below
      }
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  isMuted() {
    return this._muted;
  }

  setMuted(muted) {
    this._muted = Boolean(muted);
    this._emitAudio();
  }

  toggleMute() {
    this.setMuted(!this._muted);
    return this._muted;
  }

  isPaused() {
    return this._paused;
  }

  setPaused(paused) {
    this._setPaused(Boolean(paused));
  }

  _setPaused(paused) {
    if (this._paused === paused) return;
    this._paused = paused;
    const listeners = paused ? this._pauseListeners : this._resumeListeners;
    listeners.forEach((fn) => fn());
  }

  _emitAudio() {
    this._audioListeners.forEach((fn) => fn(this._muted));
  }

  onPause(fn) {
    this._pauseListeners.add(fn);
    return () => this._pauseListeners.delete(fn);
  }

  onResume(fn) {
    this._resumeListeners.add(fn);
    return () => this._resumeListeners.delete(fn);
  }

  onAudioChange(fn) {
    this._audioListeners.add(fn);
    return () => this._audioListeners.delete(fn);
  }
}

export const PlayablesSDK = new PlayablesSDKAdapter();
