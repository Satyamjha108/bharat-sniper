import math
import os
import struct
import subprocess
import tempfile

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT_DIR, "public", "audio")
SFX_DIR = os.path.join(OUT_DIR, "sfx")
SF2_PATH = "/tmp/GeneralUser-GS.sf2"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(SFX_DIR, exist_ok=True)


def vlq(val: int) -> bytes:
    out = [val & 0x7F]
    val >>= 7
    while val:
        out.append((val & 0x7F) | 0x80)
        val >>= 7
    return bytes(reversed(out))


class MidiTrack:
    def __init__(self) -> None:
        self.events: list[tuple[int, bytes]] = []

    def tempo(self, tick: int, bpm: float) -> None:
        us = int(60_000_000 / bpm)
        self.events.append((tick, b"\xff\x51\x03" + us.to_bytes(3, "big")))

    def program(self, tick: int, ch: int, prog: int) -> None:
        self.events.append((tick, bytes([0xC0 | ch, prog & 0x7F])))

    def cc(self, tick: int, ch: int, ctrl: int, val: int) -> None:
        self.events.append((tick, bytes([0xB0 | ch, ctrl & 0x7F, val & 0x7F])))

    def note(self, tick: int, dur: int, ch: int, pitch: int, vel: int = 96) -> None:
        self.events.append((tick, bytes([0x90 | ch, pitch & 0x7F, vel & 0x7F])))
        self.events.append((tick + max(1, dur), bytes([0x80 | ch, pitch & 0x7F, 0])))

    def to_bytes(self) -> bytes:
        self.events.sort(key=lambda e: e[0])
        buf = bytearray()
        prev = 0
        for tick, msg in self.events:
            dt = max(0, tick - prev)
            buf.extend(vlq(dt))
            buf.extend(msg)
            prev = tick
        buf.extend(b"\x00\xff\x2f\x00")
        return b"MTrk" + struct.pack(">I", len(buf)) + bytes(buf)


def write_midi(path: str, tracks: list[MidiTrack], tpq: int = 480) -> None:
    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), tpq)
    with open(path, "wb") as f:
        f.write(header)
        for tr in tracks:
            f.write(tr.to_bytes())


def render_sf2_to_wav(mid_path: str, wav_path: str, gain: float = 0.8) -> None:
    subprocess.run(
        [
            "/opt/homebrew/bin/fluidsynth",
            "-ni",
            "-g",
            str(gain),
            "-r",
            "44100",
            "-F",
            wav_path,
            SF2_PATH,
            mid_path,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def build_raga_midi(mid_path: str, bars: int = 44, bpm: float = 96.0) -> None:
    tpq = 480
    meta = MidiTrack()
    meta.tempo(0, bpm)

    # Ch0: Sitar (104), Ch1: Bansuri Flute (73), Ch2: Strings Pad (48), Ch3: Bass (33), Ch4: Taiko (116), Ch9: Percussion
    sitar = MidiTrack()
    sitar.program(0, 0, 104)
    sitar.cc(0, 0, 7, 118)
    sitar.cc(0, 0, 91, 65)

    flute = MidiTrack()
    flute.program(0, 1, 73)
    flute.cc(0, 1, 7, 92)
    flute.cc(0, 1, 91, 80)

    pad = MidiTrack()
    pad.program(0, 2, 48)
    pad.cc(0, 2, 7, 74)
    pad.cc(0, 2, 91, 85)

    bass = MidiTrack()
    bass.program(0, 3, 33)
    bass.cc(0, 3, 7, 100)

    perc = MidiTrack()
    perc.cc(0, 9, 7, 115)

    # Raag Yaman / Desh MIDI pitches (C4 = 60, D4 = 62, E4 = 64, F#4 = 66, G4 = 67, A4 = 69, B4 = 71, C5 = 72)
    motifs = [
        [(59, 1.0), (62, 1.0), (64, 1.5), (66, 0.5), (67, 2.0), (66, 1.0), (64, 1.0)],
        [(64, 1.0), (66, 1.0), (69, 1.0), (71, 1.0), (72, 2.0), (71, 1.0), (69, 1.0)],
        [(67, 1.0), (66, 0.5), (64, 0.5), (62, 1.0), (64, 1.0), (62, 1.5), (60, 2.5)],
        [(59, 0.5), (57, 0.5), (55, 1.0), (59, 1.0), (62, 1.0), (64, 2.0), (60, 2.0)],
    ]
    chords = [
        [48, 55, 60, 64],  # Sa-Pa-Sa-Ga
        [50, 57, 62, 66],  # Re-Dha-Re-Ma#
        [48, 55, 60, 67],  # Sa-Pa-Sa-Pa
        [43, 55, 59, 62],  # Pa-Pa-Ni-Re
    ]

    for bar in range(bars):
        bar_tick = bar * 4 * tpq
        # Lush Tanpura / String pad every 2 bars
        if bar % 2 == 0:
            ch = chords[(bar // 2) % len(chords)]
            for n in ch:
                pad.note(bar_tick, 8 * tpq - 40, 2, n, 58)
            bass.note(bar_tick, 2 * tpq, 3, ch[0] - 12, 86)
            bass.note(bar_tick + 2 * tpq, 2 * tpq, 3, ch[1] - 12, 76)

        # Sitar plays 8-beat phrase every 2 bars
        if bar % 2 == 0:
            motif = motifs[(bar // 2) % len(motifs)]
            cur = bar_tick
            for p, beats in motif:
                dur = int(beats * tpq * 0.92)
                sitar.note(cur, dur, 0, p, 96 + (bar % 3) * 6)
                # Bansuri echoes softly on odd cycles
                if (bar // 2) % 2 == 1:
                    flute.note(cur + tpq // 4, dur, 1, p + 12, 68)
                cur += int(beats * tpq)

        # Keherva Tabla/Dholak pattern via GM Bongo/Conga + Kick
        for step in range(8):
            t = bar_tick + step * (tpq // 2)
            if step in (0, 3, 4):
                perc.note(t, 160, 9, 36, 95 if step == 0 else 72)
                perc.note(t, 160, 9, 64, 100 if step == 0 else 78)  # Low Conga (Bayan)
            if step in (0, 2, 4, 6, 7):
                perc.note(t, 120, 9, 60 if step in (0, 4) else 61, 88)  # Hi/Lo Bongo (Dayan)
            if step in (1, 3, 5, 7):
                perc.note(t, 90, 9, 54, 48)  # Tambourine / Ghungroo accent

    write_midi(mid_path, [meta, sitar, flute, pad, bass, perc], tpq=tpq)


def build_anthem_midi(mid_path: str, bars: int = 32, bpm: float = 104.0) -> None:
    tpq = 480
    meta = MidiTrack()
    meta.tempo(0, bpm)

    sitar = MidiTrack()
    sitar.program(0, 0, 104)
    sitar.cc(0, 0, 7, 112)

    brass = MidiTrack()
    brass.program(0, 1, 61)  # Brass section for epic hook
    brass.cc(0, 1, 7, 88)

    choir = MidiTrack()
    choir.program(0, 2, 52)  # Choir Aahs
    choir.cc(0, 2, 7, 78)

    bass = MidiTrack()
    bass.program(0, 3, 38)  # Synth Bass 1
    bass.cc(0, 3, 7, 105)

    taiko = MidiTrack()
    taiko.program(0, 4, 116)  # Taiko Drum
    taiko.cc(0, 4, 7, 118)

    perc = MidiTrack()
    perc.cc(0, 9, 7, 115)

    roots = [48, 48, 44, 46]  # C, C, G#, Bb heroic Indian minor feel
    hooks = [
        [(60, 0.5), (63, 0.5), (67, 1.0), (65, 0.5), (63, 0.5), (62, 1.0)],
        [(60, 0.5), (67, 0.5), (68, 1.0), (67, 0.5), (65, 0.5), (63, 1.0)],
        [(63, 0.5), (65, 0.5), (67, 1.0), (70, 0.5), (68, 0.5), (67, 1.0)],
        [(67, 1.0), (65, 0.5), (63, 0.5), (62, 1.0), (60, 1.0)],
    ]

    for bar in range(bars):
        bar_tick = bar * 4 * tpq
        root = roots[bar % len(roots)]
        # Driving sub-bass 8ths
        for s in range(8):
            bass.note(bar_tick + s * (tpq // 2), tpq // 2 - 20, 3, root - 12, 92 if s % 2 == 0 else 72)

        # Epic Choir + Brass chord on bar start
        for n in [root, root + 7, root + 12]:
            choir.note(bar_tick, 4 * tpq - 30, 2, n + 12, 68)
        if bar % 2 == 0:
            for n in [root + 12, root + 19]:
                brass.note(bar_tick, 2 * tpq, 1, n, 84)

        # Sitar riff
        cur = bar_tick
        for p, beats in hooks[bar % len(hooks)]:
            sitar.note(cur, int(beats * tpq * 0.9), 0, p, 98)
            cur += int(beats * tpq)

        # Heavy Desi Dhol + Taiko + Snare/Hat groove
        for step in range(8):
            t = bar_tick + step * (tpq // 2)
            if step in (0, 3, 4):
                taiko.note(t, 200, 4, 48 if step == 0 else 43, 112 if step == 0 else 86)
                perc.note(t, 160, 9, 36, 108)
            if step in (2, 6):
                perc.note(t, 150, 9, 38, 100)  # Snare
            perc.note(t, 80, 9, 42, 72 if step % 2 == 0 else 50)  # Hi-hat
            if step in (1, 5, 7):
                perc.note(t, 110, 9, 60, 82)  # Bongo syncopation

    write_midi(mid_path, [meta, sitar, brass, choir, bass, taiko, perc], tpq=tpq)


def build_intro_boom_midi(mid_path: str) -> None:
    tpq = 480
    meta = MidiTrack()
    meta.tempo(0, 90.0)
    taiko = MidiTrack()
    taiko.program(0, 0, 116)
    brass = MidiTrack()
    brass.program(0, 1, 61)
    sitar = MidiTrack()
    sitar.program(0, 2, 104)
    choir = MidiTrack()
    choir.program(0, 3, 52)

    taiko.note(0, 900, 0, 36, 127)
    taiko.note(240, 800, 0, 43, 110)
    for n in [48, 55, 60, 67]:
        brass.note(60, 1500, 1, n, 102)
        choir.note(60, 1700, 3, n + 12, 85)
    for idx, p in enumerate([60, 62, 64, 67, 72]):
        sitar.note(120 + idx * 140, 600, 2, p, 108)

    write_midi(mid_path, [meta, taiko, brass, sitar, choir], tpq=tpq)


def master_anthem_with_vocals(raw_backing_wav: str, out_wav: str, tmp_dir: str) -> None:
    lines = [
        ("Lekha", "175", "भारत के वीर, निशाना पक्का!", 2.0),
        ("Rishi", "176", "Delhi to Agra, hold the line!", 7.5),
        ("Lekha", "174", "कदम बढ़ाओ, रक्षा का चक्र!", 13.0),
        ("Rishi", "176", "Garuda Max, lock and fire!", 18.5),
        ("Lekha", "175", "तिरंगा ऊँचा रहे सदा!", 25.0),
        ("Rishi", "176", "Through Chandni Chowk and India Gate!", 31.0),
        ("Lekha", "175", "हवा को परखो, साँस थामो!", 38.0),
        ("Rishi", "178", "Zero fear, victory is near!", 44.0),
        ("Lekha", "175", "भारत के वीर, निशाना पक्का!", 51.0),
        ("Rishi", "176", "Stand strong, strike true — Garuda Max!", 57.5),
    ]

    filter_inputs = ["-i", raw_backing_wav]
    filter_parts = [
        "[0:a]aresample=44100,aecho=0.8:0.75:40|80:0.22|0.14,equalizer=f=90:t=q:w=1.2:g=3,volume=0.88[bg]"
    ]
    mix_labels = ["[bg]"]

    for idx, (voice, rate, text, start_sec) in enumerate(lines, start=1):
        aiff_path = os.path.join(tmp_dir, f"line_{idx}.aiff")
        subprocess.run(["/usr/bin/say", "-v", voice, "-r", rate, "-o", aiff_path, text], check=True)
        filter_inputs.extend(["-i", aiff_path])
        delay_ms = int(start_sec * 1000)
        filter_parts.append(
            f"[{idx}:a]aresample=44100,pan=stereo|c0=c0|c1=c0,highpass=f=180,lowpass=f=5200,"
            f"aecho=0.8:0.75:55|105:0.35|0.22,volume=1.65,"
            f"adelay={delay_ms}|{delay_ms}[v{idx}]"
        )
        mix_labels.append(f"[v{idx}]")

    mix_expr = (
        "".join(mix_labels)
        + f"amix=inputs={len(mix_labels)}:duration=first:normalize=0,"
        + "acompressor=threshold=-14dB:ratio=3,alimiter=limit=0.94[out]"
    )
    filter_complex = ";".join(filter_parts + [mix_expr])

    subprocess.run(
        [
            "/opt/homebrew/bin/ffmpeg",
            "-y",
            *filter_inputs,
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-c:a",
            "pcm_s16le",
            "-ar",
            "44100",
            "-ac",
            "2",
            out_wav,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main() -> None:
    if not os.path.exists(SF2_PATH):
        raise FileNotFoundError(f"SoundFont missing at {SF2_PATH}")

    with tempfile.TemporaryDirectory() as tmp:
        # 1. Realistic Sampled Indian Raga Instrumental (~110s stereo WAV)
        raga_mid = os.path.join(tmp, "raga.mid")
        raga_raw = os.path.join(tmp, "raga_raw.wav")
        raga_out = os.path.join(OUT_DIR, "indian-raga-instrumental.wav")
        build_raga_midi(raga_mid, bars=44, bpm=96.0)
        render_sf2_to_wav(raga_mid, raga_raw, gain=0.85)
        subprocess.run(
            [
                "/opt/homebrew/bin/ffmpeg",
                "-y",
                "-i",
                raga_raw,
                "-af",
                "aecho=0.85:0.72:50|95:0.24|0.15,acompressor=threshold=-15dB:ratio=2.5,alimiter=limit=0.94",
                "-c:a",
                "pcm_s16le",
                "-ar",
                "44100",
                "-ac",
                "2",
                raga_out,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        print("Rendered Raga:", os.path.getsize(raga_out))

        # 2. Garuda Anthem with Sampled Orchestra/Sitar/Taiko + Vocals (~74s stereo WAV)
        anthem_mid = os.path.join(tmp, "anthem.mid")
        anthem_raw = os.path.join(tmp, "anthem_raw.wav")
        anthem_out = os.path.join(OUT_DIR, "bharat-anthem-vocals.wav")
        build_anthem_midi(anthem_mid, bars=32, bpm=104.0)
        render_sf2_to_wav(anthem_mid, anthem_raw, gain=0.8)
        master_anthem_with_vocals(anthem_raw, anthem_out, tmp)
        print("Rendered Anthem:", os.path.getsize(anthem_out))

        # 3. Grand Entry Intro Boom SFX
        intro_mid = os.path.join(tmp, "intro.mid")
        intro_raw = os.path.join(tmp, "intro_raw.wav")
        intro_out = os.path.join(SFX_DIR, "intro-boom.wav")
        build_intro_boom_midi(intro_mid)
        render_sf2_to_wav(intro_mid, intro_raw, gain=1.0)
        subprocess.run(
            [
                "/opt/homebrew/bin/ffmpeg",
                "-y",
                "-i",
                intro_raw,
                "-af",
                "silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:3.0,afade=t=out:st=2.2:d=0.8,alimiter=limit=0.95",
                "-c:a",
                "pcm_s16le",
                "-ar",
                "44100",
                "-ac",
                "2",
                intro_out,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        print("Rendered Intro Boom:", os.path.getsize(intro_out))


if __name__ == "__main__":
    main()
