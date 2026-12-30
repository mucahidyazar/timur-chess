"""Gökyüzünün bulut deseni (Poly Haven, belfast_sunset_puresky): rengi değil, yalnız her noktanın kendi yüksekliğindeki ortalamaya göre parlaklığı saklanır.
Gökyüzünü günün saatine göre src/three/sky.ts boyar. Çıktı: clouds.webp (üst yarı, 4096 px; batan güneşin yönü u = 0). Ayrıca halı dokusunu çizer."""
import re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
f = open("art/raw/ph/dusk.hdr", "rb").read(); i = f.index(b"\n\n") + 2; j = f.index(b"\n", i); h, w = map(int, re.findall(rb"\d+", f[i:j])); p = j + 1; o = np.zeros((h, w, 4), np.uint8)
for y in range(h):
    p += 4
    for c in range(4):
        x = 0
        while x < w:
            n = f[p]; p += 1
            if n > 128: o[y, x:x + n - 128, c] = f[p]; p += 1; x += n - 128
            else: o[y, x:x + n, c] = np.frombuffer(f[p:p + n], np.uint8); p += n; x += n
r = o[..., :3].astype(np.float32) * np.exp2(o[..., 3:].astype(np.float32) - 136)
band = r[int(h * .44):int(h * .5)].sum((0, 2)); band = np.convolve(np.r_[band[-200:], band, band[:200]], np.ones(401) / 401, "valid"); sun = int(band.argmax()); r = np.roll(r, -sun, 1); print("güneş", sun / w)
lum = np.log(r[:h // 2] @ np.array([.25, .6, .15], np.float32) + 1e-4)
def wide(a, k):  # yatayda dönen, dikeyde kenarı tutan geniş ortalama
    a = np.c_[a[:, -k:], a, a[:, :k]]; c = np.cumsum(np.c_[np.zeros((len(a), 1)), a], 1); a = (c[:, 2 * k + 1:] - c[:, :-2 * k - 1])[:, :w] / (2 * k + 1); q = k // 6
    a = np.r_[np.repeat(a[:1], q, 0), a, np.repeat(a[-1:], q, 0)]; c = np.cumsum(np.r_[np.zeros((1, w)), a], 0); return (c[2 * q + 1:] - c[:-2 * q - 1]) / (2 * q + 1)
rel = lum - wide(wide(lum, 260), 260); print("ayrıntı", np.percentile(rel, [1, 10, 50, 90, 99]))
Image.fromarray((np.clip(.5 + rel / 2.4, 0, 1) * 255).astype(np.uint8)).save("public/assets/textures/clouds.webp", quality=90)

# --- halı: geometrik Anadolu düzeni, düğüm dokusu ve toz -----------------
W, H = 384, 272; rng = np.random.default_rng(4); im = Image.new("RGB", (W, H), (92, 22, 18)); d = ImageDraw.Draw(im)
NAVY, IVORY, OCHRE, RED, TEAL = (22, 30, 48), (188, 168, 128), (158, 104, 40), (112, 28, 20), (30, 70, 68)
for b, c in [(0, (52, 14, 12)), (6, NAVY), (9, IVORY), (11, (70, 18, 15)), (33, IVORY), (35, OCHRE), (38, NAVY), (41, RED)]: d.rectangle([b, b, W - 1 - b, H - 1 - b], fill=c)
def star(x, y, s, a, c): d.polygon([(x + (s if i % 2 == 0 else s * .55) * np.cos(np.pi * i / 8 + a), y + (s if i % 2 == 0 else s * .55) * np.sin(np.pi * i / 8 + a)) for i in range(16)], fill=c)
def octo(x, y, s, c): d.polygon([(x + s * np.cos(np.pi * (i + .5) / 4), y + s * np.sin(np.pi * (i + .5) / 4)) for i in range(8)], fill=c)
for x in np.linspace(22, W - 23, 19):
    for y in (22, H - 23): octo(x, y, 9, NAVY); star(x, y, 7, 0, OCHRE); octo(x, y, 2.4, RED)
for y in np.linspace(22, H - 23, 13)[1:-1]:
    for x in (22, W - 23): octo(x, y, 9, NAVY); star(x, y, 7, 0, OCHRE); octo(x, y, 2.4, RED)
for x in (108, 192, 276): octo(x, H / 2, 50, NAVY); octo(x, H / 2, 45, OCHRE); octo(x, H / 2, 42, TEAL); star(x, H / 2, 36, 0, IVORY); star(x, H / 2, 32, 0, RED); octo(x, H / 2, 14, NAVY); star(x, H / 2, 11, .39, OCHRE)
for x in np.arange(58, W - 50, 28):
    for y in (58, H - 59): d.polygon([(x, y - 9), (x + 9, y), (x, y + 9), (x - 9, y)], fill=NAVY); d.polygon([(x, y - 5), (x + 5, y), (x, y + 5), (x - 5, y)], fill=IVORY)
a = np.asarray(im.resize((W * 4, H * 4), Image.NEAREST), float); yy, xx = np.mgrid[:H * 4, :W * 4]
a *= (.80 + .2 * np.abs(np.sin(xx * np.pi / 4)) * np.abs(np.sin((yy + (xx // 4 % 2) * 2) * np.pi / 4)))[..., None] * rng.normal(1, .09, a.shape[:2])[..., None]
def cloud(s): return np.asarray(Image.fromarray((rng.random((s, s)) * 255).astype(np.uint8)).resize((W * 4, H * 4), Image.BICUBIC), float) / 255
a *= (rng.normal(1, .05, (H * 4, 1)) * np.ones((1, W * 4)))[..., None]
dust = np.clip(cloud(9) * .8 + cloud(40) * .45 - .32, 0, .62)[..., None]; a = a * (1 - dust) + np.array([128, 98, 66]) * dust
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save("public/assets/textures/carpet.webp", quality=86)
