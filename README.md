# Bharat Sniper: Tactical Ops

An original, offline-capable 3D tactical sniper & action shooter built with **TypeScript**, **Three.js**, **Vite**, and **Capacitor (Android)**—featuring iconic Indian urban and heritage battlefields, Free Fire-style dual-weapon combat controls, icon-only mobile HUD ergonomics, and procedural Indian background music.

---

## Key Features

### Indian Maps & Campaign (6 Operations across 3 Sectors)
1. **New Delhi — India Gate / Kartavya Path (`delhi-gate`)**
   - *OP 01: Kartavya Recon* — Eliminate hostile sentries and rooftop spotters along Kartavya Path with the India Gate monument, tricolor flag, DTC-style buses, auto-rickshaws, and police barricades.
   - *OP 02: Convoy Intercept* — Neutralize armed hijackers and an armored Convoy Commander while protecting civilian commuters.
2. **Agra — Taj Heritage Road (`agra-taj`)**
   - *OP 03: Agra Bazaar Overwatch* — Hunt syndicate lookouts across Mughal sandstone market stalls and balconies overlooking the Taj Mahal & Yamuna backdrop.
   - *OP 04: Yamuna Sunset Lockdown* — Compensate for strong river crosswinds or push forward with cover against 6 hostiles.
3. **Old Delhi — Chandni Chowk / Red Fort Night Ops (`old-delhi-night`)**
   - *OP 05: Red Rampart Silence* — Night operation under sodium streetlamps and illuminated bazaar signs in front of Lahori Gate.
   - *OP 06: Chandni Chowk Finale* — High-stakes final showdown against 7 syndicate operatives and the armored Warlord.

### Controls & Combat Mechanics
- **Icon-Only Mobile-First HUD:** Clean SVG action signs (no cluttered text overlays) with a bottom-left **Virtual Movement Joystick**, **Left & Right Fire** triggers, **Scope**, **Zoom (`4X–12X`)**, **Breath Hold**, **Jump**, **Crouch**, **Sprint**, **Reload**, **Kavach Cover Wall**, **Medkit**, and **Quick-Switch**.
- **Full PC Support:**
  - `W A S D` / Arrow Keys: Move (`Shift`: Sprint)
  - `Space`: Jump (onto crates & barricades) | `C`: Crouch
  - `Right-Click` / `E`: Toggle Scope | `Scroll Wheel`: Cycle Zoom (`4x` / `8x` / `10x` / `12x`)
  - `Shift` (while scoped): Hold Breath to steady sniper sway
  - `Left-Click` / `F`: Fire (hold for `INSAS-X AR` automatic fire)
  - `Q` / `1` / `2`: Quick-Switch Sniper ↔ Assault Rifle
  - `G`: Deploy **Kavach Cover Wall** (blocks enemy tracer bullets)
  - `H` / `4`: Apply **Medkit** (`+50` armor)
  - `R`: Reload | `L`: Toggle FPS Mouse Pointer Lock
- **Ballistics & Kill-Cam:** Rangefinder distance readout, crosswind drift & drop at range, distinct head/body hitboxes, floating damage numbers, and slow-motion **Bullet Cam** on lethal headshots and final eliminations.
- **Animated Tactical AI:** Articulated NPC walk/run cycles, line-of-sight alerting, strafing under fire, muzzle flashes, and physical tracer projectiles blocked by vehicles, barricades, and Kavach walls.

### Indian Audio & Music
- **Indian Raga Instrumental** (`public/audio/indian-raga-instrumental.wav`): Synthesized tanpura drone, Karplus-Strong plucked sitar/santoor raga phrases, and Keherva tabla percussion.
- **Bharat Anthem (Hindi + English Vocals)** (`public/audio/bharat-anthem-vocals.wav`): Energetic desi bass + percussion backing with rhythmic Hindi/English tactical anthem vocals and synchronized HUD lyrics.
- **Procedural SFX (`src/audio/soundEngine.ts`):** Web Audio API sniper crack & echo, bolt cycle, AR bursts, footsteps, jump, cover deploy, reload, heartbeat, and headshot chimes.

### Arsenal & Progression (Saved Offline in `localStorage`)
- **3 Unlockable Sniper Rifles:** *Vidhwansak .308*, *Trishul X-90*, *Garuda .50 AMR* + secondary **INSAS-X AR**.
- **Upgrades:** Damage, Stability (sway reduction), Reload Speed, and Magazine Capacity.

---

## Tech Stack
- **3D Engine:** [Three.js](https://threejs.org/) (`WebGLRenderer`, ACES Filmic tone mapping, PCF soft shadows)
- **Language & Bundler:** TypeScript + Vite (`base: './'` for offline/WebView compatibility)
- **Mobile Runtime:** Capacitor (`@capacitor/android`) configured in landscape fullscreen with uncompressed WAV audio streaming (`noCompress 'wav'`)

---

## Development & Build

### Prerequisites
- Node.js `20+` (tested on Node `26.12.1`)
- For Android APK builds: JDK `25` + Android SDK (`platforms;android-34` / `build-tools;34.0.0`)

### Run Web Version Locally
```bash
npm install
python3 scripts/generate_audio.py   # Generates Indian Raga & Vocal Anthem WAV tracks
npm run dev
```

### Production Web Build
```bash
npm run build
```

### Build Android APK (or Download Prebuilt Release)
Download `Bharat-Sniper-v1.0.apk` from [GitHub Releases](https://github.com/Satyamjha108/bharat-sniper/releases), or build locally:
```bash
python3 scripts/generate_audio.py
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```
The compiled APK is output to `android/app/build/outputs/apk/debug/app-debug.apk`.
