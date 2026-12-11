# GARUDA MAX — India Battle Ops

**Made by Satyam Jha**

**Live Website:** [https://satyamjha108.github.io/bharat-sniper/](https://satyamjha108.github.io/bharat-sniper/)
**Android App (.apk):** [Download Garuda Max APK (v1.1.0 · 54 MB)](https://github.com/Satyamjha108/bharat-sniper/releases/download/v1.1.0/Garuda-Max-v1.1.apk)

An offline-capable 3D third-person tactical sniper & action shooter built with **TypeScript**, **Three.js**, **Vite**, and **Capacitor (Android)**—featuring textured 3D Indian city arenas, Free Fire MAX-inspired third-person + scope controls, an ergonomic icon-only mobile HUD, real recorded CC0 firearm audio, and studio-sampled Indian background music.

---

## Screenshots & Gameplay

![Gameplay Demo](assets/demo.gif)

---

## Key Features

### 3D Indian Arenas (6 Operations across 3 Sectors)
1. **New Delhi — India Gate / Kartavya Path (`delhi-gate`)**
   - Wide asphalt boulevard with cross-streets, walkable stepped sniping watchtowers, India Gate monument, fluttering tricolor flag, DTC-style buses, moving auto-rickshaws, police barricades, and textured sandstone colonnades.
2. **Agra — Taj Heritage Road (`agra-taj`)**
   - Textured Mughal sandstone bazaar with colorful stalls, balconies, moving traffic, and the Taj Mahal + Yamuna riverfront across the skyline.
3. **Old Delhi — Chandni Chowk / Red Fort Night Ops (`old-delhi-night`)**
   - Night operation under warm sodium streetlamps and illuminated bazaar signs in front of Lahori Gate.

### Controls & Free Fire-Style Ergonomics
- **Grand Intro Splash:** Animated **"MADE BY SATYAM JHA — GARUDA MAX"** entry with synthesized Taiko/Sitar/Brass cinematic impact.
- **Third-Person + Seamless Scope:**
  - Play in **over-the-shoulder 3D third-person** (`WASD` or **Virtual Joystick**) with spring-arm wall avoidance, articulated running/jumping/crouching animations, and visible weapon handling.
  - **Auto-Sprint & Sprint Lock:** Push the joystick >70% forward or tap the Sprint sign to lock running forward.
  - **Wide Crystal-Clear Scope:** Tap the Scope sign (`E` / Right-Click) to enter Sniper Scope (`2.5X` / `4.5X` / `6X–7.5X`) or Red-Dot ADS on the `INSAS-X AR`.
- **Ergonomic Mobile Right-Thumb Arc:** Clean SVG signs only—large **Fire** trigger, **Scope**, **Jump**, **Crouch**, **Reload**, plus context-sensitive **Zoom** & **Breath** signs when scoped, **Left Fire** & **Sprint Lock** above the joystick, and **Top-Right Weapon Cards** (`1: Sniper | 2: INSAS-X AR | ⇄`).
- **Tactical Utilities:** Deploy **Kavach Cover Walls** (`G`) to block enemy tracer bullets, or apply **Medkits** (`H`) to restore `+50 HP`.

### Studio Audio Pipeline
- **Real Sampled Indian Music:** Rendered via `FluidSynth` + `GeneralUser-GS` SoundFont (`Sitar`, `Bansuri`, `Strings`, `Taiko`, `Choir`, `Tabla/Bongo` percussion) in two tracks:
  - *Indian Raga Instrumental*
  - *Garuda Anthem (Hindi + English Vocals)* with synchronized HUD lyrics
- **Real Recorded CC0 Firearm SFX:** Trimmed & mastered `.30-06` bolt-action sniper, `7.62x39` assault rifle, and distant enemy gunfire recordings (`FreeFirearmsSFXLibrary`, CC0 1.0) mixed through Web Audio API for zero-latency polyphonic playback.

---

## Build & Run

### Generate Audio & Branding Assets
```bash
# Requires ffmpeg, fluidsynth, and GeneralUser-GS.sf2 at /tmp/GeneralUser-GS.sf2
python3 scripts/generate_audio.py
python3 scripts/generate_branding.py
```

### Run Web Version
```bash
npm install
npm run dev
```

### Build Android APK
Download the prebuilt APK from [GitHub Releases](https://github.com/Satyamjha108/bharat-sniper/releases), or build locally:
```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```
The compiled APK is output to `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Project Structure

```text
├── android/            # Capacitor Android project
├── public/             # Static assets, CC0 SFX & Indian music tracks
├── releases/           # Prebuilt APK artifacts
├── scripts/            # Audio & branding asset generators
├── src/
│   ├── audio/          # Web Audio API polyphonic firearm & music mixer
│   ├── data/           # Arena sectors, weapons & mission configs
│   ├── game/           # Three.js TPP controller, scope & AI enemies
│   ├── main.ts         # App entry point
│   ├── style.css       # Mobile HUD & UI styling
│   └── types.ts        # Shared TypeScript interfaces
├── capacitor.config.ts
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── LICENSE
```

---

Crafted by **Satyam Jha** ([@Satyamjha108](https://github.com/Satyamjha108)) · Released under the MIT License.
