import math
import os
import random
import subprocess
import tempfile
import wave
from array import array

SR = 44100
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT_DIR, "public", "audio")
os.makedirs(OUT_DIR, exist_ok=True)


def write_mono_wav(path: str, samples: list[float] | array) -> None:
    peak = max((abs(x) for x in samples), default=1.0) or 1.0
    scale = 30000.0 / max(peak, 1.0)
    pcm = array("h", (max(-32767, min(32767, int(x * scale))) for x in samples))
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def karplus_strong(freq: float, dur_sec: float, brightness: float = 0.5, bend_semitones: float = 0.0) -> list[float]:
    n = int(SR * dur_sec)
    period = max(4, int(SR / freq))
    ring = [random.uniform(-1.0, 1.0) for _ in range(period)]
    # Smooth initial noise for warm plucked sitar tone
    for _ in range(2):
        ring = [0.5 * ring[i] + 0.5 * ring[(i + 1) % period] for i in range(period)]

    out = [0.0] * n
    idx = 0
    decay = 0.9965 if freq < 300 else 0.9945
    prev = 0.0
    for i in range(n):
        # Optional meend (glide) in first 18% of note
        cur = ring[idx]
        nxt = ring[(idx + 1) % period]
        val = decay * (brightness * cur + (1.0 - brightness) * nxt)
        # Add subtle sitar jawari buzz (2nd harmonic warmth)
        out[i] = val + 0.14 * val * val
        ring[idx] = val
        idx = (idx + 1) % period
        if bend_semitones != 0.0 and i % 64 == 0 and i < int(n * 0.25):
            # Subtle pitch drift via fractional feedback blend
            prev = cur
            ring[idx] = 0.85 * ring[idx] + 0.15 * prev
    # Quick anti-click fade in/out
    fade_in = min(220, n // 10)
    fade_out = min(1800, n // 4)
    for i in range(fade_in):
        out[i] *= i / fade_in
    for i in range(fade_out):
        out[n - 1 - i] *= i / fade_out
    return out


def add_note(buf: list[float], start_sec: float, note: list[float], gain: float) -> None:
    s = int(start_sec * SR)
    end = min(len(buf), s + len(note))
    for i in range(s, end):
        buf[i] += note[i - s] * gain


def add_tabla_bayan(buf: list[float], start_sec: float, gain: float = 0.55) -> None:
    s = int(start_sec * SR)
    dur = int(0.32 * SR)
    phase = 0.0
    for i in range(min(dur, len(buf) - s)):
        t = i / SR
        freq = 64.0 + 78.0 * math.exp(-t * 22.0)
        phase += 2.0 * math.pi * freq / SR
        env = math.exp(-t * 9.5) * min(1.0, t * 250.0)
        buf[s + i] += math.sin(phase) * env * gain


def add_tabla_dayan(buf: list[float], start_sec: float, pitch: float = 415.0, gain: float = 0.35) -> None:
    s = int(start_sec * SR)
    dur = int(0.18 * SR)
    for i in range(min(dur, len(buf) - s)):
        t = i / SR
        tone = math.sin(2.0 * math.pi * pitch * t) + 0.45 * math.sin(2.0 * math.pi * pitch * 1.52 * t)
        snap = (random.uniform(-1.0, 1.0)) * math.exp(-t * 65.0)
        env = math.exp(-t * 18.0) * min(1.0, t * 400.0)
        buf[s + i] += (tone * env * 0.7 + snap * 0.45) * gain


def build_tanpura_and_raga(duration_sec: float, bpm: float = 96.0) -> list[float]:
    n = int(SR * duration_sec)
    buf = [0.0] * n
    beat = 60.0 / bpm

    # Warm Tanpura drone (Sa=130.81, Pa=196.0, Sa'=261.63)
    for i in range(n):
        t = i / SR
        shimmer = 0.72 + 0.28 * math.sin(2.0 * math.pi * 0.22 * t)
        drone = (
            0.22 * math.sin(2.0 * math.pi * 130.81 * t)
            + 0.12 * math.sin(2.0 * math.pi * 261.63 * t)
            + 0.09 * math.sin(2.0 * math.pi * 196.00 * t)
            + 0.04 * math.sin(2.0 * math.pi * 392.00 * t)
        )
        # Gentle loop crossfade at edges
        fade = 1.0
        if t < 0.8:
            fade = t / 0.8
        elif duration_sec - t < 0.8:
            fade = (duration_sec - t) / 0.8
        buf[i] = drone * shimmer * fade * 0.45

    # Raag Yaman / Desh inspired note frequencies (C4 scale with F#4 & B4)
    scale = {
        "S": 261.63,
        "R": 293.66,
        "G": 329.63,
        "m": 369.99,  # Tivra Ma
        "P": 392.00,
        "D": 440.00,
        "N": 493.88,
        "S2": 523.25,
        "R2": 587.33,
        "G2": 659.25,
        "P_low": 196.00,
        "D_low": 220.00,
        "N_low": 246.94,
    }

    phrases = [
        [("N_low", 1), ("R", 1), ("G", 1.5), ("m", 0.5), ("P", 2), ("m", 1), ("G", 1)],
        [("G", 1), ("m", 1), ("D", 1), ("N", 1), ("S2", 2), ("N", 1), ("D", 1)],
        [("P", 1), ("m", 0.5), ("G", 0.5), ("R", 1), ("G", 1), ("R", 1.5), ("S", 2.5)],
        [("N_low", 0.5), ("D_low", 0.5), ("P_low", 1), ("N_low", 1), ("R", 1), ("G", 2), ("S", 2)],
        [("S2", 1), ("R2", 1), ("G2", 1.5), ("R2", 0.5), ("S2", 1.5), ("N", 1), ("D", 1.5)],
        [("P", 1), ("D", 1), ("N", 1), ("S2", 1), ("N", 1), ("D", 1), ("P", 2)],
        [("m", 1), ("P", 1), ("G", 1), ("m", 1), ("R", 1), ("G", 1), ("S", 2)],
        [("P_low", 1), ("N_low", 1), ("R", 1), ("G", 1), ("m", 1), ("P", 1), ("S", 2)],
    ]

    # Tile phrases across duration & add Keherva 8-beat tabla groove
    t_cur = 0.25
    phrase_idx = 0
    while t_cur < duration_sec - 4.0:
        for sym, beats in phrases[phrase_idx % len(phrases)]:
            if t_cur >= duration_sec - 1.5:
                break
            dur = beats * beat * 1.15
            note = karplus_strong(scale[sym], dur, brightness=0.52, bend_semitones=0.3)
            add_note(buf, t_cur, note, 0.38)
            t_cur += beats * beat
        phrase_idx += 1

    # Tabla Keherva 8-beat groove
    step = beat * 0.5
    t_perc = 0.0
    step_idx = 0
    while t_perc < duration_sec - 0.5:
        b = step_idx % 8
        if b in (0, 3, 4):
            add_tabla_bayan(buf, t_perc, 0.5 if b == 0 else 0.36)
        if b in (0, 2, 4, 6, 7):
            add_tabla_dayan(buf, t_perc, 420.0 if b in (0, 4) else 365.0, 0.28)
        t_perc += step
        step_idx += 1

    return buf


def generate_vocal_anthem(tmp_dir: str, out_wav: str) -> None:
    dur = 72.0
    bpm = 104.0
    beat = 60.0 / bpm
    backing = build_tanpura_and_raga(dur, bpm=bpm)
    # Add energetic sub-bass pulse on beats
    n = len(backing)
    for step_idx in range(int(dur / (beat * 2))):
        t0 = step_idx * beat * 2
        s0 = int(t0 * SR)
        bass_freq = 65.41 if (step_idx % 4) in (0, 1) else 73.42
        for i in range(min(int(beat * 1.8 * SR), n - s0)):
            t = i / SR
            env = math.exp(-t * 3.5) * min(1.0, t * 80.0)
            backing[s0 + i] += math.sin(2.0 * math.pi * bass_freq * t) * env * 0.28

    backing_wav = os.path.join(tmp_dir, "anthem_backing.wav")
    write_mono_wav(backing_wav, backing)

    # Synthesize rhythmic Hindi + English vocal anthem lines with macOS Indian voices
    lines = [
        ("Lekha", "175", "भारत के वीर, निशाना पक्का!", 2.0),
        ("Rishi", "175", "Delhi to Agra, hold the line!", 7.5),
        ("Lekha", "172", "कदम बढ़ाओ, रक्षा का चक्र!", 13.0),
        ("Rishi", "175", "Bharat Sniper, lock and fire!", 18.5),
        ("Lekha", "175", "तिरंगा ऊँचा रहे सदा!", 25.0),
        ("Rishi", "175", "Through Chandni Chowk and India Gate!", 31.0),
        ("Lekha", "175", "हवा को परखो, साँस थामो!", 38.0),
        ("Rishi", "178", "Zero fear, victory is near!", 44.0),
        ("Lekha", "175", "भारत के वीर, निशाना पक्का!", 51.0),
        ("Rishi", "175", "Stand strong, strike true, Bharat Sniper!", 57.5),
    ]

    filter_inputs = ["-i", backing_wav]
    filter_parts = ["[0:a]aresample=44100,pan=stereo|c0=c0|c1=c0,aecho=0.8:0.7:45|75:0.25|0.18[bg]"]
    mix_labels = ["[bg]"]

    for idx, (voice, rate, text, start_sec) in enumerate(lines, start=1):
        aiff_path = os.path.join(tmp_dir, f"line_{idx}.aiff")
        subprocess.run(
            ["/usr/bin/say", "-v", voice, "-r", rate, "-o", aiff_path, text],
            check=True,
        )
        filter_inputs.extend(["-i", aiff_path])
        delay_ms = int(start_sec * 1000)
        filter_parts.append(
            f"[{idx}:a]aresample=44100,highpass=f=180,lowpass=f=4800,"
            f"aecho=0.8:0.75:60|110:0.35|0.22,volume=1.55,"
            f"adelay={delay_ms}|{delay_ms}[v{idx}]"
        )
        mix_labels.append(f"[v{idx}]")

    mix_expr = "".join(mix_labels) + f"amix=inputs={len(mix_labels)}:duration=first:normalize=0,acompressor=threshold=-14dB:ratio=3,alimiter=limit=0.92[out]"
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
    with tempfile.TemporaryDirectory() as tmp:
        # 1) Indian Raga Instrumental (~108s stereo WAV ~19 MB)
        print("Synthesizing Indian Raga Instrumental...")
        raga_mono = build_tanpura_and_raga(108.0, bpm=94.0)
        raga_raw = os.path.join(tmp, "raga_raw.wav")
        write_mono_wav(raga_raw, raga_mono)
        raga_out = os.path.join(OUT_DIR, "indian-raga-instrumental.wav")
        subprocess.run(
            [
                "/opt/homebrew/bin/ffmpeg",
                "-y",
                "-i",
                raga_raw,
                "-af",
                "pan=stereo|c0=c0|c1=c0,aecho=0.85:0.72:55|95:0.30|0.20,lowpass=f=6500,alimiter=limit=0.92",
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
        print("Saved:", raga_out, os.path.getsize(raga_out))

        # 2) Bharat Anthem Vocal Track (~72s stereo WAV ~12.7 MB)
        print("Synthesizing Bharat Anthem Vocal Track...")
        anthem_out = os.path.join(OUT_DIR, "bharat-anthem-vocals.wav")
        generate_vocal_anthem(tmp, anthem_out)
        print("Saved:", anthem_out, os.path.getsize(anthem_out))


if __name__ == "__main__":
    main()
