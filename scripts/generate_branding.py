import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")


def write_png(path: str, width: int, height: int, rgba_bytes: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)
        raw_rows.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw_rows), 6)) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


def render_garuda_icon(size: int, round_mask: bool = False) -> bytes:
    buf = bytearray(size * size * 4)
    cx = size * 0.5
    cy = size * 0.5
    r_max = size * 0.48
    for y in range(size):
        ny = (y - cy) / r_max
        for x in range(size):
            nx = (x - cx) / r_max
            d = math.hypot(nx, ny)
            idx = (y * size + x) * 4
            if round_mask and d > 0.98:
                buf[idx : idx + 4] = b"\x00\x00\x00\x00"
                continue
            # Deep obsidian-navy radial background
            bg_mix = max(0.0, 1.0 - d * 0.75)
            r = int(10 + 18 * bg_mix)
            g = int(14 + 24 * bg_mix)
            b = int(24 + 42 * bg_mix)
            a = 255

            # Outer saffron-gold ring
            if 0.80 <= d <= 0.90:
                t = (ny + 1.0) * 0.5
                r = int(255 * (1 - t * 0.15))
                g = int(153 * (1 - t * 0.35) + 200 * t * 0.35)
                b = int(51 * (1 - t))

            # Sharp cyber-wings / Garuda V-crest
            ax = abs(nx)
            if 0.14 <= ax <= 0.76 and -0.45 <= ny <= 0.38:
                wing_y_top = -0.35 + (ax - 0.14) * 0.45
                wing_y_bot = wing_y_top + 0.13 + (0.76 - ax) * 0.12
                if wing_y_top <= ny <= wing_y_bot or (wing_y_top + 0.2 <= ny <= wing_y_bot + 0.18 and ax <= 0.58):
                    r, g, b = 255, 165, 45

            # Center sniper crosshair & emerald core
            if (abs(nx) < 0.035 and 0.18 <= abs(ny) <= 0.65) or (abs(ny) < 0.035 and 0.18 <= abs(nx) <= 0.65):
                r, g, b = 248, 250, 252
            if d < 0.13:
                r, g, b = 34, 197, 94

            buf[idx] = max(0, min(255, r))
            buf[idx + 1] = max(0, min(255, g))
            buf[idx + 2] = max(0, min(255, b))
            buf[idx + 3] = a
    return bytes(buf)


def render_splash(w: int, h: int) -> bytes:
    buf = bytearray(w * h * 4)
    icon_r = min(w, h) * 0.24
    cx = w * 0.5
    cy = h * 0.5
    for y in range(h):
        for x in range(w):
            dx = (x - cx) / icon_r
            dy = (y - cy) / icon_r
            d = math.hypot(dx, dy)
            idx = (y * w + x) * 4
            glow = math.exp(-d * 1.4)
            r = int(10 + 45 * glow)
            g = int(14 + 28 * glow)
            b = int(24 + 20 * glow)
            if 0.82 <= d <= 0.90:
                r, g, b = 255, 153, 51
            ax = abs(dx)
            if 0.15 <= ax <= 0.76 and -0.45 <= dy <= 0.35:
                wt = -0.35 + (ax - 0.15) * 0.45
                if wt <= dy <= wt + 0.14:
                    r, g, b = 255, 175, 55
            if d < 0.12:
                r, g, b = 34, 197, 94
            buf[idx] = min(255, r)
            buf[idx + 1] = min(255, g)
            buf[idx + 2] = min(255, b)
            buf[idx + 3] = 255
    return bytes(buf)


def main() -> None:
    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    for folder, px in densities.items():
        sq = render_garuda_icon(px, round_mask=False)
        rd = render_garuda_icon(px, round_mask=True)
        write_png(os.path.join(RES, folder, "ic_launcher.png"), px, px, sq)
        write_png(os.path.join(RES, folder, "ic_launcher_foreground.png"), px, px, rd)
        write_png(os.path.join(RES, folder, "ic_launcher_round.png"), px, px, rd)

    splash_bytes = render_splash(640, 360)
    for d in ["drawable", "drawable-land-mdpi", "drawable-land-hdpi", "drawable-land-xhdpi", "drawable-land-xxhdpi", "drawable-land-xxxhdpi"]:
        write_png(os.path.join(RES, d, "splash.png"), 640, 360, splash_bytes)
    print("Generated Garuda Max Android icons & splash screens.")


if __name__ == "__main__":
    main()
