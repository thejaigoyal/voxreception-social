#!/usr/bin/env python3
"""Turn a raw 9:16 AI clip into a finished VoxReception reel.

Runs in the Higgsfield sandbox (ffmpeg, Pillow and Montserrat ExtraBold are preinstalled there).

Usage:
    python3 video/edit.py <spec.json> <raw.mp4> <out_dir>

Writes to <out_dir>:
    reel.mp4    720x1280, 24 fps, H.264 + AAC: the clip with crisp text overlays, then a 3 s end card
    cover.jpg   9:16 frame used as the Reel cover (the frame at spec.cover_at, with its overlay)
    poster.jpg  1080x1350 (4:5) still for LinkedIn image posts when video upload isn't available
    frames/     one contact frame per overlay plus the end card, for the visual check

spec.json (the "edit" object of a video in video/videos.json):
{
  "clip_seconds": 14,                 # optional: trim the raw clip to this length
  "overlays": [
    {"start": 0, "end": 3, "type": "title", "title": "3:07 a.m.", "subtitle": "A customer wants to buy."},
    {"start": 5, "end": 9, "type": "checklist", "items": ["Checks stock", "Builds the cart"], "stagger": 0.8},
    {"start": 9, "end": 11, "type": "title", "title": "Paid.", "subtitle": "Payment link sent.", "y": 0.18}
  ],
  "end_card": {"tagline": "Sells while you sleep.", "seconds": 3},
  "cover_at": 1.2,
  "blur": [{"start": 9.3, "end": 11.3, "x": 0, "y": 1000, "w": 90, "h": 280}],   # optional
  "music": {"url": "https://.../bed.mp3", "volume": 0.55, "clip_volume": 0.7}            # optional upbeat bed under the whole reel
}
An overlay with start 0 is the hook: it shows on the very first frame with no fade-in.
Title "y" is the vertical position of the title as a share of the height (default 0.17).
Keep titles under ~18 characters and subtitles under ~32 so they fit on one line.
"""
import json
import os
import subprocess
import sys
import urllib.request

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 720, 1280, 24
LIME = (212, 255, 79, 255)
WHITE = (255, 255, 255, 255)
GREY = (190, 196, 204, 255)
BG = (11, 13, 16, 255)
DEMO_LINE = "Call it: +1 (859) 724-5646"
SITE = "voxreception.com"

SANS_PATHS = [
    "/usr/share/fonts/truetype/higgsfield/Montserrat-ExtraBold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
FRAUNCES_URL = "https://github.com/google/fonts/raw/main/ofl/fraunces/Fraunces%5BSOFT,WONK,opsz,wght%5D.ttf"
FRAUNCES_PATH = os.path.expanduser("~/fonts/Fraunces.ttf")


def run(cmd):
    subprocess.run(cmd, check=True)


def sans(size):
    for p in SANS_PATHS:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default(size)


def serif(size):
    if not os.path.exists(FRAUNCES_PATH):
        try:
            os.makedirs(os.path.dirname(FRAUNCES_PATH), exist_ok=True)
            urllib.request.urlretrieve(FRAUNCES_URL, FRAUNCES_PATH)
        except Exception:
            pass
    if os.path.exists(FRAUNCES_PATH):
        f = ImageFont.truetype(FRAUNCES_PATH, size)
        try:
            f.set_variation_by_name("Bold")
        except Exception:
            pass
        return f
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", size)


def fit(font_fn, text, size, max_w):
    """Largest font size <= size that keeps text within max_w."""
    while size > 14:
        f = font_fn(size)
        if f.getbbox(text)[2] <= max_w:
            return f
        size -= 2
    return font_fn(size)


def shadowed(layer, draw_fn):
    """Draw text with a soft dark shadow so it reads on any background."""
    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(shadow), (0, 0, 0, 200))
    shadow = shadow.filter(ImageFilter.GaussianBlur(6))
    layer.alpha_composite(shadow)
    draw_fn(ImageDraw.Draw(layer), None)


def scrim(top, bottom):
    """Dark vertical gradient behind the text band."""
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    mid = (top + bottom) / 2
    half = max(1, (bottom - top) / 2)
    for y in range(max(0, int(top)), min(H, int(bottom))):
        a = int(110 * (1 - abs(y - mid) / half))
        d.line([(0, y), (W, y)], fill=(0, 0, 0, max(0, a)))
    return layer


def centered(d, y, text, font, fill):
    w = font.getbbox(text)[2]
    d.text(((W - w) / 2, y), text, font=font, fill=fill)


def title_png(o, path):
    y = int(H * o.get("y", 0.17))
    tf = fit(sans, o["title"], 76, W - 80)
    sf = fit(sans, o.get("subtitle", ""), 36, W - 80) if o.get("subtitle") else None
    layer = scrim(y - 90, y + 200)

    def draw(d, shadow):
        centered(d, y, o["title"], tf, shadow or LIME)
        if sf:
            centered(d, y + 98, o["subtitle"], sf, shadow or WHITE)

    shadowed(layer, draw)
    layer.save(path)


def check_icon(d, x, y, r, shadow):
    d.ellipse([x, y, x + 2 * r, y + 2 * r], fill=shadow or LIME)
    if not shadow:
        d.line([(x + r * 0.55, y + r * 1.05), (x + r * 0.9, y + r * 1.4), (x + r * 1.5, y + r * 0.65)], fill=BG, width=max(3, r // 4))


def checklist_png(o, n, path):
    items = o["items"][:n]
    f = sans(34)
    gap = 62
    y0 = int(H * o.get("y", 0.11))
    widest = max(f.getbbox(t)[2] for t in o["items"]) + 56
    x0 = max(30, (W - widest) // 2)
    layer = scrim(y0 - 60, y0 + gap * len(o["items"]) + 60)

    def draw(d, shadow):
        for i, t in enumerate(items):
            y = y0 + i * gap
            check_icon(d, x0, y + 4, 18, shadow)
            d.text((x0 + 56, y), t, font=f, fill=shadow or WHITE)

    shadowed(layer, draw)
    layer.save(path)


def logo(d, cx, cy, r):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=LIME, width=max(4, r // 6))
    d.ellipse([cx - r * 0.38, cy - r * 0.38, cx + r * 0.38, cy + r * 0.38], fill=LIME)


def end_card_png(ec, path):
    img = Image.new("RGBA", (W, H), BG)
    d = ImageDraw.Draw(img)
    logo(d, W // 2, 470, 52)
    centered(d, 555, "VoxReception", serif(70), WHITE)
    centered(d, 680, ec["tagline"], fit(sans, ec["tagline"], 38, W - 80), LIME)
    centered(d, 790, DEMO_LINE, sans(32), WHITE)
    centered(d, 845, SITE, sans(28), GREY)
    img.convert("RGB").save(path)


def strip_layer():
    """Dark band fading up from the bottom of the 1080x1350 poster."""
    layer = Image.new("RGBA", (1080, 1350), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for y in range(1020, 1350):
        a = min(240, int(240 * (y - 1020) / 150))
        d.line([(0, y), (1080, y)], fill=(11, 13, 16, a))
    return layer


def probe_duration(p):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def has_audio(p):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", p], capture_output=True, text=True)
    return bool(out.stdout.strip())


def main(spec_path, raw, out):
    spec = json.load(open(spec_path))
    os.makedirs(os.path.join(out, "layers"), exist_ok=True)
    os.makedirs(os.path.join(out, "frames"), exist_ok=True)
    clip_len = min(spec.get("clip_seconds") or 999, probe_duration(raw))

    # 1. Text layers as transparent PNGs, each with a time window.
    layers = []  # (png, start, end, fade_in, fade_out)
    for i, o in enumerate(spec.get("overlays", [])):
        start, end = float(o["start"]), min(float(o["end"]), clip_len)
        if o["type"] == "title":
            p = os.path.join(out, "layers", f"o{i}.png")
            title_png(o, p)
            # an overlay that starts at 0 is the hook: show it on the very first frame, no fade-in
            layers.append((p, start, end, start > 0.05, True))
        elif o["type"] == "checklist":
            stagger = float(o.get("stagger", 0.8))
            for n in range(1, len(o["items"]) + 1):
                p = os.path.join(out, "layers", f"o{i}_{n}.png")
                checklist_png(o, n, p)
                s = start + (n - 1) * stagger
                e = start + n * stagger if n < len(o["items"]) else end
                # only the first step fades in and the last fades out, so rows don't flicker
                layers.append((p, s, e, n == 1 and s > 0.05, n == len(o["items"])))
        else:
            raise SystemExit(f"unknown overlay type {o['type']}")

    # 2. Clip + overlays, normalised to 720x1280 @ 24 fps.
    body = os.path.join(out, "body.mp4")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", raw]
    for p, *_ in layers:
        cmd += ["-loop", "1", "-t", f"{clip_len:.2f}", "-i", p]
    fc = [f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},setsar=1,trim=0:{clip_len:.2f},setpts=PTS-STARTPTS[v0]"]
    prev = "v0"
    # Blur boxes hide stray brand logos or garbled text the model drew: {"start","end","x","y","w","h"} in 720x1280 pixels.
    for j, b in enumerate(spec.get("blur", [])):
        fc.append(f"[{prev}]split[bb{j}][bs{j}]")
        fc.append(f"[bs{j}]crop={b['w']}:{b['h']}:{b['x']}:{b['y']},boxblur=18:3[bk{j}]")
        fc.append(f"[bb{j}][bk{j}]overlay={b['x']}:{b['y']}:enable='between(t,{b['start']},{b['end']})'[bv{j}]")
        prev = f"bv{j}"
    for k, (_, s, e, fin, fout) in enumerate(layers, start=1):
        fades = []
        if fin:
            fades.append(f"fade=t=in:st={s:.2f}:d=0.25:alpha=1")
        if fout:
            fades.append(f"fade=t=out:st={max(s, e - 0.25):.2f}:d=0.25:alpha=1")
        fc.append(f"[{k}:v]" + ",".join(["format=rgba"] + fades) + f"[l{k}]")
        fc.append(f"[{prev}][l{k}]overlay=0:0:enable='between(t,{s:.3f},{e:.3f})'[v{k}]")
        prev = f"v{k}"
    audio = has_audio(raw)
    if not audio:  # silent clip: add a silent track so concat and the platforms are happy
        cmd += ["-f", "lavfi", "-t", f"{clip_len:.2f}", "-i", "anullsrc=r=48000:cl=stereo"]
    cmd += ["-filter_complex", ";".join(fc), "-map", f"[{prev}]"]
    if audio:
        cmd += ["-map", "0:a", "-af", f"atrim=0:{clip_len:.2f},afade=t=out:st={max(0, clip_len - 0.8):.2f}:d=0.8"]
    else:
        cmd += ["-map", f"{len(layers) + 1}:a"]
    cmd += ["-t", f"{clip_len:.2f}", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-ar", "48000", "-ac", "2", body]
    run(cmd)

    # 3. End card.
    ec = spec.get("end_card") or {"tagline": "Your AI receptionist picks up."}
    ec_secs = float(ec.get("seconds", 3))
    ec_png = os.path.join(out, "frames", "end-card.jpg")
    end_card_png(ec, ec_png)
    ec_mp4 = os.path.join(out, "endcard.mp4")
    run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-t", f"{ec_secs}", "-i", ec_png, "-f", "lavfi", "-t", f"{ec_secs}", "-i", "anullsrc=r=48000:cl=stereo",
         "-vf", f"fps={FPS},format=yuv420p,fade=t=in:st=0:d=0.4", "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-ar", "48000", "-ac", "2", "-shortest", ec_mp4])

    # 4. Concatenate.
    reel = os.path.join(out, "reel.mp4")
    music = spec.get("music")
    if music:
        # Upbeat music bed under the whole reel (clip + end card). The clip's own sound stays, a bit lower.
        src = music.get("path") or music["url"]
        if src.startswith("http"):
            mp = os.path.join(out, "music_src")
            urllib.request.urlretrieve(src, mp)
            src = mp
        total = clip_len + ec_secs
        mv, cv = float(music.get("volume", 0.55)), float(music.get("clip_volume", 0.7))
        fc = (f"[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a0];"
              f"[a0]volume={cv}[a1];"
              f"[2:a]atrim=0:{total:.2f},asetpts=PTS-STARTPTS,volume={mv},afade=t=out:st={max(0, total - 1.2):.2f}:d=1.2[m];"
              f"[a1][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]")
        run(["ffmpeg", "-v", "error", "-y", "-i", body, "-i", ec_mp4, "-i", src, "-filter_complex", fc,
             "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-c:a", "aac", "-ar", "48000", "-movflags", "+faststart", reel])
    else:
        run(["ffmpeg", "-v", "error", "-y", "-i", body, "-i", ec_mp4, "-filter_complex", "[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]",
             "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-c:a", "aac", "-movflags", "+faststart", reel])

    # 5. Cover, poster and check frames.
    cover_at = float(spec.get("cover_at", 1.2))
    cover = os.path.join(out, "cover.jpg")
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{cover_at}", "-i", reel, "-frames:v", "1", "-q:v", "3", cover])
    # Poster (4:5): the top of the cover frame, where the hook text sits, with a brand strip at the bottom.
    cov = Image.open(cover).convert("RGB")
    crop_h = int(W * 5 / 4)
    poster = cov.crop((0, 40, W, 40 + crop_h)).resize((1080, 1350)).convert("RGBA")
    poster.alpha_composite(strip_layer())
    poster = poster.convert("RGB")
    d = ImageDraw.Draw(poster)
    logo(d, 110, 1250, 40)
    d.text((175, 1205), "VoxReception", font=serif(52), fill=WHITE)
    d.text((175, 1280), f"{DEMO_LINE}  ·  {SITE}", font=sans(26), fill=LIME)
    poster.save(os.path.join(out, "poster.jpg"), quality=90)
    for i, o in enumerate(spec.get("overlays", [])):
        t = min(float(o["end"]) - 0.3, clip_len - 0.1)
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", reel, "-frames:v", "1", "-vf", "scale=360:-1", "-q:v", "5", os.path.join(out, "frames", f"overlay-{i}.jpg")])
    print(json.dumps({"reel": reel, "seconds": round(probe_duration(reel), 2), "cover": cover, "poster": os.path.join(out, "poster.jpg")}))


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
