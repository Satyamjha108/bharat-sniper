import './style.css';
import { MISSIONS } from './data/missions';
import {
  MAX_UPGRADE_LEVEL,
  WEAPONS,
  defaultUpgradeState,
  getComputedWeaponStats,
  getUpgradeCost,
} from './data/weapons';
import { SoundEngine } from './audio/soundEngine';
import { MusicPlayer, type MusicMode } from './audio/musicPlayer';
import { SniperGame } from './game/SniperGame';
import type { HudSnapshot, MissionConfig, MissionOutcome, SaveData, WeaponUpgradeState } from './types';

const SAVE_KEY = 'garuda-max-save-v1';

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        credits: parsed.credits ?? 600,
        unlockedWeapons: parsed.unlockedWeapons ?? ['vidhwansak-308'],
        equippedWeaponId: parsed.equippedWeaponId ?? 'vidhwansak-308',
        upgrades: parsed.upgrades ?? { 'vidhwansak-308': defaultUpgradeState() },
        completedMissions: parsed.completedMissions ?? {},
        sensitivity: parsed.sensitivity ?? 1.0,
        muted: parsed.muted ?? false,
        musicMode: parsed.musicMode ?? 'raga',
        musicVolume: parsed.musicVolume ?? 0.42,
      };
    }
  } catch {
    // ignore corrupted save
  }
  return {
    credits: 600,
    unlockedWeapons: ['vidhwansak-308'],
    equippedWeaponId: 'vidhwansak-308',
    upgrades: { 'vidhwansak-308': defaultUpgradeState() },
    completedMissions: {},
    sensitivity: 1.0,
    muted: false,
    musicMode: 'raga',
    musicVolume: 0.42,
  };
}

let save = loadSave();
function persistSave(): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

const sound = new SoundEngine();
sound.setMuted(save.muted);

const music = new MusicPlayer();
music.setMuted(save.muted);
music.setVolume(save.musicVolume);
music.setMode(save.musicMode, false);

// Grand Entry Splash ("MADE BY SATYAM JHA — GARUDA MAX")
const introSplash = document.getElementById('intro-splash')!;
let introDismissed = false;
function dismissIntro(withAudio: boolean): void {
  if (introDismissed) return;
  introDismissed = true;
  if (withAudio) {
    sound.playIntroBoom();
    music.ensurePlaying();
  }
  introSplash.classList.add('fade-out');
  setTimeout(() => introSplash.classList.add('hidden'), 460);
}
introSplash.addEventListener('click', () => dismissIntro(true));
introSplash.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' || e.code === 'Space') dismissIntro(true);
});
setTimeout(() => dismissIntro(false), 3200);

const stageEl = document.getElementById('game-stage')!;
const commandHub = document.getElementById('command-hub')!;
const hudTop = document.getElementById('hud-top')!;
const hudBottom = document.getElementById('hud-bottom')!;
const hitFeed = document.getElementById('hit-feed')!;
const scopeOverlay = document.getElementById('scope-overlay')!;
const arReticle = document.getElementById('ar-reticle')!;
const hipCrosshair = document.getElementById('hip-crosshair')!;
const damagePopupsEl = document.getElementById('damage-popups')!;
const radarBlipsEl = document.getElementById('radar-blips')!;
const bulletCamBanner = document.getElementById('bullet-cam-banner')!;
const damageFlash = document.getElementById('damage-flash')!;
const lyricPillEl = document.getElementById('music-lyric')!;

const hubCreditsEl = document.getElementById('hub-credits')!;
const panelMissions = document.getElementById('panel-missions')!;
const panelArsenal = document.getElementById('panel-arsenal')!;
const panelControls = document.getElementById('panel-controls')!;

const tabMissions = document.getElementById('tab-missions')!;
const tabArsenal = document.getElementById('tab-arsenal')!;
const tabControls = document.getElementById('tab-controls')!;

const briefingDialog = document.getElementById('briefing-dialog') as HTMLDialogElement;
const pauseDialog = document.getElementById('pause-dialog') as HTMLDialogElement;
const outcomeDialog = document.getElementById('outcome-dialog') as HTMLDialogElement;

let selectedMission: MissionConfig = MISSIONS[0];
let activeMission: MissionConfig | null = null;
let damageTimer = 0;

const game = new SniperGame(stageEl, sound, {
  onHudUpdate: renderHud,
  onMissionEnd: handleMissionEnd,
  onDamageFlash: () => {
    damageFlash.classList.add('active');
    clearTimeout(damageTimer);
    damageTimer = window.setTimeout(() => damageFlash.classList.remove('active'), 240);
  },
});
game.setSensitivity(save.sensitivity);

const starterWeapon = WEAPONS.find((w) => w.id === save.equippedWeaponId) ?? WEAPONS[0];
game.startMission(MISSIONS[0], starterWeapon, save.upgrades[starterWeapon.id] ?? defaultUpgradeState());
game.setPaused(true);

function setHudVisible(visible: boolean): void {
  hudTop.classList.toggle('hidden', !visible);
  hudBottom.classList.toggle('hidden', !visible);
  commandHub.classList.toggle('hidden', visible);
  if (!visible) {
    scopeOverlay.classList.add('hidden');
    arReticle.classList.add('hidden');
    hipCrosshair.classList.add('hidden');
    hitFeed.classList.add('hidden');
    bulletCamBanner.classList.add('hidden');
    lyricPillEl.classList.add('hidden');
    damagePopupsEl.replaceChildren();
  }
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatCompass(yaw: number): string {
  const deg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(deg / 45) % 8;
  return `${dirs[idx]} • ${Math.round(deg)}°`;
}

function renderHud(hud: HudSnapshot): void {
  if (!activeMission) return;

  music.setDucked(hud.holdingBreath);

  document.getElementById('hud-compass')!.textContent = formatCompass(hud.yaw);
  document.getElementById('hud-targets')!.textContent = `${hud.targetsAlive}/${hud.targetsTotal}`;
  document.getElementById('hud-timer')!.textContent = formatClock(hud.timeRemaining);
  document.getElementById('hud-hp')!.textContent = String(hud.playerHp);
  const hpFill = document.getElementById('hud-hp-fill')!;
  hpFill.style.width = `${hud.playerHp}%`;
  hpFill.style.background =
    hud.playerHp > 45 ? 'linear-gradient(90deg, #22c55e, #84cc16)' : 'linear-gradient(90deg, #ef4444, #f97316)';

  const alertPill = document.getElementById('hud-alert-pill')!;
  const statusEl = document.getElementById('hud-status')!;
  if (hud.alertedCount > 0) {
    alertPill.classList.remove('alert-off');
    alertPill.classList.add('alert-on');
    statusEl.textContent = `ALERT (${hud.alertedCount})`;
  } else {
    alertPill.classList.remove('alert-on');
    alertPill.classList.add('alert-off');
    statusEl.textContent = 'STEALTH';
  }

  document.getElementById('hud-walls')!.textContent = String(hud.walls);
  document.getElementById('hud-medkits')!.textContent = String(hud.medkits);
  document.getElementById('hud-zoom-badge')!.textContent = `${hud.zoom}X`;

  document.getElementById('slot-1-name')!.textContent = hud.sniperName;
  document.getElementById('slot-1-ammo')!.textContent = `${hud.ammo}/${hud.maxAmmo}`;
  document.getElementById('slot-2-name')!.textContent = hud.arName;
  document.getElementById('slot-2-ammo')!.textContent = `${hud.arAmmo}/${hud.arMaxAmmo}`;
  document.getElementById('slot-1-btn')!.classList.toggle('active', hud.activeSlot === 1);
  document.getElementById('slot-2-btn')!.classList.toggle('active', hud.activeSlot === 2);

  const reloadTrack = document.getElementById('hud-reload-bar')!;
  const reloadFill = document.getElementById('hud-reload-fill')!;
  reloadTrack.classList.toggle('active', hud.reloading);
  reloadFill.style.width = `${Math.round(hud.reloadProgress * 100)}%`;

  document.getElementById('btn-scope')!.classList.toggle('active', hud.scoped);
  document.getElementById('btn-breath')!.classList.toggle('active', hud.holdingBreath);
  document.getElementById('btn-crouch')!.classList.toggle('active', hud.crouching);
  document.getElementById('btn-sprint')!.classList.toggle('active', hud.sprinting);
  document.getElementById('btn-fps-lock')!.classList.toggle('active', hud.pointerLocked);

  // Context-sensitive Zoom & Breath only appear while scoped on Sniper
  const showSniperScope = hud.scoped && hud.activeSlot === 1 && !hud.bulletCamActive;
  const showArAds = hud.scoped && hud.activeSlot === 2 && !hud.bulletCamActive;
  document.getElementById('btn-zoom')!.classList.toggle('hidden', !showSniperScope);
  document.getElementById('btn-breath')!.classList.toggle('hidden', !showSniperScope);

  scopeOverlay.classList.toggle('hidden', !showSniperScope);
  arReticle.classList.toggle('hidden', !showArAds);
  hipCrosshair.classList.toggle('hidden', showSniperScope || showArAds || hud.bulletCamActive);
  bulletCamBanner.classList.toggle('hidden', !hud.bulletCamActive);

  if (showSniperScope) {
    document.getElementById('scope-zoom-label')!.textContent = `${hud.zoom}X`;
    document.getElementById('scope-range-label')!.textContent =
      hud.distanceMeters !== null ? `${hud.distanceMeters} m` : '-- m';
    const windDir = hud.windX > 0 ? '→' : hud.windX < 0 ? '←' : '•';
    document.getElementById('scope-wind-label')!.textContent = `WIND ${windDir} ${Math.abs(hud.windX).toFixed(1)} m/s`;
    document.getElementById('scope-breath-label')!.textContent = `BREATH ${hud.breath}%`;
  }

  const lyric = music.getCurrentLyric();
  if (lyric && !showSniperScope) {
    lyricPillEl.textContent = lyric;
    lyricPillEl.classList.remove('hidden');
  } else {
    lyricPillEl.classList.add('hidden');
  }

  radarBlipsEl.replaceChildren();
  for (const b of hud.radarBlips) {
    const dot = document.createElement('span');
    dot.className = `radar-blip ${b.alerted ? 'alerted' : ''} ${b.isHvt ? 'hvt' : ''}`;
    dot.style.left = `${50 + b.dx * 42}%`;
    dot.style.top = `${50 + b.dz * 42}%`;
    radarBlipsEl.appendChild(dot);
  }

  damagePopupsEl.replaceChildren();
  for (const p of hud.floatingDamages) {
    const el = document.createElement('div');
    el.className = `dmg-popup ${p.headshot ? 'headshot' : ''}`;
    el.style.left = `${p.xPct}%`;
    el.style.top = `${p.yPct}%`;
    el.textContent = p.text;
    damagePopupsEl.appendChild(el);
  }

  if (hud.lastHitMessage) {
    hitFeed.textContent = hud.lastHitMessage;
    hitFeed.classList.remove('hidden');
  } else {
    hitFeed.classList.add('hidden');
  }
}

function renderHub(): void {
  hubCreditsEl.textContent = `₹${save.credits.toLocaleString('en-IN')}`;
  renderMissionsPanel();
  renderArsenalPanel();
  updateAudioLabels();
  updateMusicUI();
}

function renderMissionsPanel(): void {
  panelMissions.replaceChildren();
  for (const m of MISSIONS) {
    const comp = save.completedMissions[m.id];
    const card = document.createElement('article');
    card.className = 'mission-card';
    const starsText = comp ? '★'.repeat(comp.stars) + '☆'.repeat(3 - comp.stars) : '☆☆☆';
    card.innerHTML = `
      <div>
        <div class="card-kicker">OP 0${m.number} • ${m.operationType}</div>
        <h2>${m.title}</h2>
        <p class="hub-subtitle">${m.sectorName}</p>
      </div>
      <div class="card-meta">
        <span>Targets: ${m.targets.length} | Reward: ₹${m.rewardCredits}</span>
        <span class="stars" aria-label="${comp?.stars ?? 0} of 3 stars">${starsText}</span>
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'primary-btn';
    btn.textContent = comp ? 'Replay Operation' : 'Select Operation';
    btn.addEventListener('click', () => {
      music.ensurePlaying();
      openBriefing(m);
    });
    card.appendChild(btn);
    panelMissions.appendChild(card);
  }
}

function renderArsenalPanel(): void {
  panelArsenal.replaceChildren();
  for (const w of WEAPONS) {
    const unlocked = save.unlockedWeapons.includes(w.id);
    const equipped = save.equippedWeaponId === w.id;
    const upg = save.upgrades[w.id] ?? defaultUpgradeState();
    const stats = getComputedWeaponStats(w, upg);

    const card = document.createElement('article');
    card.className = `weapon-card ${equipped ? 'equipped' : ''}`;
    card.innerHTML = `
      <div>
        <div class="card-kicker">${equipped ? 'EQUIPPED RIFLE' : unlocked ? 'UNLOCKED' : `LOCKED • ₹${w.cost}`}</div>
        <h2>${w.name}</h2>
        <p class="hub-subtitle">${w.subtitle}</p>
      </div>
      <div class="card-meta">
        <span>DMG ${stats.damage} • MAG ${stats.magSize} • ZOOM ${Math.max(...w.zoomLevels)}X</span>
      </div>
    `;

    if (!unlocked) {
      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'primary-btn';
      buyBtn.disabled = save.credits < w.cost;
      buyBtn.textContent = `Unlock Rifle (₹${w.cost})`;
      buyBtn.addEventListener('click', () => {
        if (save.credits < w.cost) return;
        save.credits -= w.cost;
        save.unlockedWeapons.push(w.id);
        save.upgrades[w.id] = defaultUpgradeState();
        save.equippedWeaponId = w.id;
        persistSave();
        renderHub();
      });
      card.appendChild(buyBtn);
    } else {
      const upgSpec: Array<[keyof WeaponUpgradeState, string, string]> = [
        ['damageLvl', 'Damage', `${stats.damage}`],
        ['stabilityLvl', 'Stability', `Sway ${stats.sway}`],
        ['reloadLvl', 'Reload Speed', `${stats.reloadSec}s`],
        ['magLvl', 'Magazine', `${stats.magSize} rds`],
      ];
      for (const [key, label, valText] of upgSpec) {
        const lvl = upg[key];
        const cost = getUpgradeCost(lvl);
        const row = document.createElement('div');
        row.className = 'upgrade-row';
        row.innerHTML = `<span>${label} (Lv.${lvl}/${MAX_UPGRADE_LEVEL}) — <strong>${valText}</strong></span>`;
        const upgBtn = document.createElement('button');
        upgBtn.type = 'button';
        upgBtn.className = 'mini-btn';
        if (lvl >= MAX_UPGRADE_LEVEL) {
          upgBtn.textContent = 'MAX';
          upgBtn.disabled = true;
        } else {
          upgBtn.textContent = `₹${cost}`;
          upgBtn.disabled = save.credits < cost;
          upgBtn.addEventListener('click', () => {
            if (save.credits < cost) return;
            save.credits -= cost;
            save.upgrades[w.id] = { ...upg, [key]: lvl + 1 };
            persistSave();
            renderHub();
          });
        }
        row.appendChild(upgBtn);
        card.appendChild(row);
      }

      const eqBtn = document.createElement('button');
      eqBtn.type = 'button';
      eqBtn.className = equipped ? 'secondary-btn' : 'primary-btn';
      eqBtn.disabled = equipped;
      eqBtn.textContent = equipped ? 'Equipped' : 'Equip Rifle';
      eqBtn.addEventListener('click', () => {
        save.equippedWeaponId = w.id;
        persistSave();
        renderHub();
      });
      card.appendChild(eqBtn);
    }

    panelArsenal.appendChild(card);
  }
}

function openBriefing(m: MissionConfig): void {
  selectedMission = m;
  document.getElementById('briefing-title')!.textContent = `OP 0${m.number}: ${m.title}`;
  document.getElementById('briefing-sector')!.textContent = `${m.sectorName} • ${m.operationType}`;
  document.getElementById('briefing-body')!.textContent = m.briefing;
  const windText = m.windX === 0 ? 'Calm' : `${Math.abs(m.windX).toFixed(1)} m/s ${m.windX > 0 ? 'East' : 'West'}`;
  document.getElementById('briefing-meta')!.innerHTML = `
    <div><strong>Targets:</strong> ${m.targets.length}</div>
    <div><strong>Civilians:</strong> ${m.civilians.length}</div>
    <div><strong>Wind:</strong> ${windText}</div>
    <div><strong>Reward:</strong> ₹${m.rewardCredits}</div>
  `;
  briefingDialog.showModal();
}

function deployMission(m: MissionConfig): void {
  activeMission = m;
  music.ensurePlaying();
  const weapon = WEAPONS.find((w) => w.id === save.equippedWeaponId) ?? WEAPONS[0];
  const upg = save.upgrades[weapon.id] ?? defaultUpgradeState();
  setHudVisible(true);
  game.startMission(m, weapon, upg);
}

function handleMissionEnd(outcome: MissionOutcome): void {
  if (!activeMission) return;
  save.credits += outcome.earnedCredits;
  if (outcome.victory) {
    const prev = save.completedMissions[activeMission.id];
    save.completedMissions[activeMission.id] = {
      stars: Math.max(prev?.stars ?? 0, outcome.stars),
      bestScore: Math.max(prev?.bestScore ?? 0, outcome.score),
    };
  }
  persistSave();
  renderHub();

  document.getElementById('outcome-title')!.textContent = outcome.victory
    ? 'OPERATION COMPLETE'
    : 'OPERATION FAILED';
  document.getElementById('outcome-reason')!.textContent = outcome.reason;
  document.getElementById('outcome-stars')!.textContent =
    outcome.victory ? '★'.repeat(outcome.stars) + '☆'.repeat(3 - outcome.stars) : '✕';

  const acc = outcome.shotsFired > 0 ? Math.round((outcome.shotsHit / outcome.shotsFired) * 100) : 0;
  document.getElementById('outcome-stats')!.innerHTML = `
    <div><strong>Score:</strong> ${outcome.score}</div>
    <div><strong>Earned:</strong> +₹${outcome.earnedCredits}</div>
    <div><strong>Headshots:</strong> ${outcome.headshots}</div>
    <div><strong>Accuracy:</strong> ${acc}% (${outcome.shotsHit}/${outcome.shotsFired})</div>
  `;

  const idx = MISSIONS.findIndex((x) => x.id === activeMission?.id);
  const nextBtn = document.getElementById('btn-outcome-next') as HTMLButtonElement;
  nextBtn.classList.toggle('hidden', !outcome.victory || idx < 0 || idx >= MISSIONS.length - 1);

  outcomeDialog.showModal();
}

function updateAudioLabels(): void {
  document.getElementById('icon-sound-on')!.classList.toggle('hidden', save.muted);
  document.getElementById('icon-sound-off')!.classList.toggle('hidden', !save.muted);
  document.getElementById('btn-hub-mute')!.textContent = save.muted ? 'Master Audio: OFF' : 'Master Audio: ON';
}

function updateMusicUI(): void {
  const tagMap: Record<MusicMode, string> = { raga: 'RAGA', anthem: 'SONG', off: 'OFF' };
  document.getElementById('hud-music-tag')!.textContent = tagMap[save.musicMode];
  document.getElementById('btn-music')!.classList.toggle('active', save.musicMode !== 'off');
  document.getElementById('btn-music-raga')!.classList.toggle('active-choice', save.musicMode === 'raga');
  document.getElementById('btn-music-anthem')!.classList.toggle('active-choice', save.musicMode === 'anthem');
  document.getElementById('btn-music-off')!.classList.toggle('active-choice', save.musicMode === 'off');
}

function selectMusicMode(mode: MusicMode): void {
  save.musicMode = mode;
  music.setMode(mode, true);
  persistSave();
  updateMusicUI();
}

function switchTab(active: 'missions' | 'arsenal' | 'controls'): void {
  tabMissions.classList.toggle('active', active === 'missions');
  tabArsenal.classList.toggle('active', active === 'arsenal');
  tabControls.classList.toggle('active', active === 'controls');
  tabMissions.setAttribute('aria-selected', String(active === 'missions'));
  tabArsenal.setAttribute('aria-selected', String(active === 'arsenal'));
  tabControls.setAttribute('aria-selected', String(active === 'controls'));
  panelMissions.classList.toggle('hidden', active !== 'missions');
  panelArsenal.classList.toggle('hidden', active !== 'arsenal');
  panelControls.classList.toggle('hidden', active !== 'controls');
}

tabMissions.addEventListener('click', () => switchTab('missions'));
tabArsenal.addEventListener('click', () => switchTab('arsenal'));
tabControls.addEventListener('click', () => switchTab('controls'));

for (const dlg of [briefingDialog, pauseDialog, outcomeDialog]) {
  dlg.addEventListener('close', () => {
    dlg.returnValue = '';
  });
}

document.getElementById('btn-briefing-cancel')!.addEventListener('click', () => briefingDialog.close());
document.getElementById('btn-briefing-deploy')!.addEventListener('click', () => {
  briefingDialog.close();
  deployMission(selectedMission);
});

document.getElementById('btn-pause')!.addEventListener('click', () => {
  game.setPaused(true);
  pauseDialog.showModal();
});
pauseDialog.addEventListener('cancel', () => game.setPaused(false));
document.getElementById('btn-pause-resume')!.addEventListener('click', () => {
  pauseDialog.close();
  game.setPaused(false);
});
document.getElementById('btn-pause-restart')!.addEventListener('click', () => {
  pauseDialog.close();
  if (activeMission) deployMission(activeMission);
});
document.getElementById('btn-pause-abort')!.addEventListener('click', () => {
  pauseDialog.close();
  activeMission = null;
  game.setPaused(true);
  setHudVisible(false);
  renderHub();
});

document.getElementById('btn-outcome-hub')!.addEventListener('click', () => {
  outcomeDialog.close();
  activeMission = null;
  setHudVisible(false);
  renderHub();
});
document.getElementById('btn-outcome-retry')!.addEventListener('click', () => {
  outcomeDialog.close();
  if (activeMission) deployMission(activeMission);
});
document.getElementById('btn-outcome-next')!.addEventListener('click', () => {
  outcomeDialog.close();
  const idx = MISSIONS.findIndex((x) => x.id === activeMission?.id);
  if (idx >= 0 && idx + 1 < MISSIONS.length) deployMission(MISSIONS[idx + 1]);
});

function bindHudTap(id: string, handler: () => void): void {
  const btn = document.getElementById(id)!;
  btn.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    handler();
  });
}

bindHudTap('btn-scope', () => game.toggleScope());
bindHudTap('btn-zoom', () => game.cycleZoom(1));
bindHudTap('btn-jump', () => game.jump());
bindHudTap('btn-crouch', () => game.toggleCrouch());
bindHudTap('btn-sprint', () => game.toggleSprint());
bindHudTap('btn-reload', () => game.startReload());
bindHudTap('btn-quick-switch', () => game.switchWeapon());
bindHudTap('slot-1-btn', () => game.switchWeapon(1));
bindHudTap('slot-2-btn', () => game.switchWeapon(2));
bindHudTap('btn-wall', () => game.deployKavachWall());
bindHudTap('btn-medkit', () => game.useMedkit());
bindHudTap('btn-fps-lock', () => game.togglePointerLock());
bindHudTap('btn-music', () => {
  const next = music.cycleMode();
  save.musicMode = next;
  persistSave();
  updateMusicUI();
});

document.getElementById('btn-music-raga')!.addEventListener('click', () => selectMusicMode('raga'));
document.getElementById('btn-music-anthem')!.addEventListener('click', () => selectMusicMode('anthem'));
document.getElementById('btn-music-off')!.addEventListener('click', () => selectMusicMode('off'));

for (const fireId of ['btn-fire', 'btn-fire-left']) {
  const fbtn = document.getElementById(fireId)!;
  fbtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    fbtn.blur();
    game.setAutoFire(true);
  });
  fbtn.addEventListener('pointerup', () => game.setAutoFire(false));
  fbtn.addEventListener('pointercancel', () => game.setAutoFire(false));
  fbtn.addEventListener('pointerleave', () => game.setAutoFire(false));
}

const breathBtn = document.getElementById('btn-breath')!;
breathBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  breathBtn.blur();
  game.setHoldingBreath(true);
});
breathBtn.addEventListener('pointerup', () => game.setHoldingBreath(false));
breathBtn.addEventListener('pointerleave', () => game.setHoldingBreath(false));
breathBtn.addEventListener('pointercancel', () => game.setHoldingBreath(false));

const joyZone = document.getElementById('joystick-zone')!;
const joyKnob = document.getElementById('joystick-knob')!;
let joyPointerId: number | null = null;

function updateJoystickFromEvent(e: PointerEvent): void {
  const rect = joyZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.38;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  game.setJoystick(dx / maxR, dy / maxR);
}

joyZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joyPointerId = e.pointerId;
  joyZone.setPointerCapture(e.pointerId);
  updateJoystickFromEvent(e);
});
joyZone.addEventListener('pointermove', (e) => {
  if (e.pointerId === joyPointerId) updateJoystickFromEvent(e);
});
const resetJoystick = (e: PointerEvent) => {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null;
  joyKnob.style.transform = 'translate(-50%, -50%)';
  game.setJoystick(0, 0);
};
joyZone.addEventListener('pointerup', resetJoystick);
joyZone.addEventListener('pointercancel', resetJoystick);

const toggleMute = () => {
  save.muted = !save.muted;
  sound.setMuted(save.muted);
  music.setMuted(save.muted);
  persistSave();
  updateAudioLabels();
};
bindHudTap('btn-mute', toggleMute);
document.getElementById('btn-hub-mute')!.addEventListener('click', toggleMute);

const musicVolSlider = document.getElementById('music-vol-slider') as HTMLInputElement;
const musicVolValue = document.getElementById('music-vol-value')!;
musicVolSlider.value = String(save.musicVolume);
musicVolValue.textContent = `${Math.round(save.musicVolume * 100)}%`;
musicVolSlider.addEventListener('input', () => {
  const val = parseFloat(musicVolSlider.value);
  save.musicVolume = val;
  musicVolValue.textContent = `${Math.round(val * 100)}%`;
  music.setVolume(val);
  persistSave();
});

const sensSlider = document.getElementById('sens-slider') as HTMLInputElement;
const sensValue = document.getElementById('sens-value')!;
sensSlider.value = String(save.sensitivity);
sensValue.textContent = `${save.sensitivity.toFixed(1)}x`;
sensSlider.addEventListener('input', () => {
  const val = parseFloat(sensSlider.value);
  save.sensitivity = val;
  sensValue.textContent = `${val.toFixed(1)}x`;
  game.setSensitivity(val);
  persistSave();
});

document.getElementById('btn-reset-save')!.addEventListener('click', () => {
  localStorage.removeItem(SAVE_KEY);
  save = loadSave();
  sound.setMuted(save.muted);
  music.setMuted(save.muted);
  music.setVolume(save.musicVolume);
  music.setMode(save.musicMode, false);
  game.setSensitivity(save.sensitivity);
  sensSlider.value = String(save.sensitivity);
  sensValue.textContent = `${save.sensitivity.toFixed(1)}x`;
  musicVolSlider.value = String(save.musicVolume);
  musicVolValue.textContent = `${Math.round(save.musicVolume * 100)}%`;
  renderHub();
});

renderHub();
