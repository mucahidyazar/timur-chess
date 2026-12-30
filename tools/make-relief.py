"""Çerçevenin oymasını üretir: kıvrımdal, rumi yaprak ve boncuk dizisi. Çıktı: yükseklik, normal, gölge (AO)."""
import sys, zlib, struct, numpy as np
W, H, SS = 2048, 1024, 1
u, v = np.meshgrid((np.arange(W) + .5) / H, (np.arange(H) + .5) / H)   # u 0..2, v 0..1
def png(path, a):
    a = np.clip(np.rint(a * 255), 0, 255).astype(np.uint8); h, w = a.shape[:2]; c = 1 if a.ndim == 2 else 3
    raw = b"".join(b"\0" + a[i].tobytes() for i in range(h)); ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0 if c == 1 else 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw, 6)) + ch(b"IEND", b""))
hmap = np.zeros((H, W))
def wrap(du): return (du + 1) % 2 - 1
def stamp(pts, wid, height=1.0):
    """Yuvarlak sırtlı dal: noktalar boyunca değişen kalınlık."""
    global hmap
    pts, wid = np.asarray(pts), np.asarray(wid)
    for (a, b, wa, wb) in zip(pts[:-1], pts[1:], wid[:-1], wid[1:]):
        r = max(wa, wb); y0, y1 = int(max(0, (min(a[1], b[1]) - r) * H)), int(min(H, (max(a[1], b[1]) + r) * H + 1))
        x0, x1 = int(np.floor((min(a[0], b[0]) - r) * H)), int((max(a[0], b[0]) + r) * H + 1); cols = np.arange(x0, x1) % W
        if y1 <= y0: continue
        X, Y = np.meshgrid((np.arange(x0, x1) + .5) / H, (np.arange(y0, y1) + .5) / H)
        d = b - a; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / (d @ d + 1e-12), 0, 1)
        q = np.hypot(X - a[0] - d[0] * t, Y - a[1] - d[1] * t) / (wa + (wb - wa) * t + 1e-6)
        p = np.sqrt(np.clip(1 - q * q, 0, 1)) * height; sub = hmap[y0:y1][:, cols]; hmap[np.ix_(range(y0, y1), cols)] = np.maximum(sub, p)
def leaf(c, ang, L, w, curl=.9, lobes=3):
    """Rumi yaprak: kıvrılan gövde ve bir yanında küçülen dilimler, ortasında damar oluğu."""
    t = np.linspace(0, 1, 26); a = ang + curl * t * 1.5; p = np.c_[np.cumsum(np.cos(a)), np.cumsum(np.sin(a))] * L / 26 + c
    prof = np.sin(np.pi * np.clip(t * .93 + .07, 0, 1)) ** .7; stamp(p, .006 + w * prof, .95)
    for i in range(lobes):
        k = 5 + i * 6; s = 1 - i * .22; q = p[k]; b = a[k] - np.sign(curl) * 1.15
        tt = np.linspace(0, 1, 12); aa = b + np.sign(curl) * tt * 1.6; r = np.c_[np.cumsum(np.cos(aa)), np.cumsum(np.sin(aa))] * L * .036 * s + q
        stamp(r, (.008 + w * .62 * np.sin(np.pi * (tt * .85 + .15))) * s, .82)
    global hmap
    for i in range(3, 22):
        x, y = p[i]; r = .0065; xs = np.arange(int((x - r) * H), int((x + r) * H) + 1); ys = np.arange(int((y - r) * H), int((y + r) * H) + 1); ys = ys[(ys >= 0) & (ys < H)]
        X, Y = np.meshgrid((xs + .5) / H, (ys + .5) / H); g = np.clip(1 - np.hypot(X - x, Y - y) / r, 0, 1); hmap[np.ix_(ys, xs % W)] -= .22 * g
lo, hi = .17, .83; mid, amp = .5, .19
x = np.linspace(-.1, 2.1, 420); stamp(np.c_[x, mid + amp * np.sin(np.pi * x)], np.full(420, .026))
for n, s in ((0, 1), (1, -1)):
    cx, cy = n + .5, mid - s * .035; th = np.linspace(0, 2 * np.pi * 1.62, 120); rad = .235 * (1 - th / th.max()) ** .78 + .018
    start = np.pi * (1.0 if s > 0 else 1.0); ang = start + th * (-s); pts = np.c_[cx + rad * np.cos(ang) * 1.18, cy + rad * np.sin(ang)]
    stamp(pts, np.linspace(.022, .012, 120)); 
    r = np.hypot(wrap(u - cx), v - cy); a = np.arctan2(v - cy, wrap(u - cx)); fl = .064 * (.72 + .28 * np.abs(np.cos(2.5 * a)) ** .8)
    hmap = np.maximum(hmap, np.sqrt(np.clip(1 - (r / fl) ** 2, 0, 1)) * 1.0); hmap = np.where(r < .016, 1.05 * np.sqrt(np.clip(1 - (r / .02) ** 2, 0, 1)), np.where(r < .023, .45, hmap))
    for ph, L, w, cu in ((.55, .24, .034, 1.0), (2.05, .23, .033, 1.05), (3.7, .21, .031, 1.0), (5.2, .20, .028, 1.05)):
        k = int(np.argmin(np.abs(th - ph))); p = pts[k]; out = np.arctan2(p[1] - cy, p[0] - cx); leaf(p, out - s * .75, L, w, s * cu)
    for px, L in ((n + .02, .2), (n + .98, .2)):
        py = mid + amp * np.sin(np.pi * px); leaf(np.array([px, py]), -s * .9 if px < n + .5 else np.pi + s * .9, L, .03, -s * 1.0 if px < n + .5 else s * 1.0, 2)
# İki katlı geçme: alttaki dal üsttekinin yarım adım kaymış aynasıdır.
under = np.roll(hmap[::-1], W // 4, 1); hmap = np.where(hmap > .04, hmap, np.maximum(hmap, under * .62))
inside = (v > lo - .035) & (v < hi + .035); hmap = np.where(inside, np.clip(hmap, 0, 1.05), 0)
rng = np.random.default_rng(3); g = rng.random((H // 8 + 2, W // 8)); 
yy, xx = np.arange(H) / 8, np.arange(W) / 8; yi, xi = yy.astype(int), xx.astype(int); fy, fx = (yy - yi)[:, None], (xx - xi)[None]; G = lambda a, b: g[(yi + a)][:, (xi + b) % (W // 8)]
tool = G(0,0)*(1-fx)*(1-fy) + G(0,1)*fx*(1-fy) + G(1,0)*(1-fx)*fy + G(1,1)*fx*fy
hmap = hmap * .86 + (tool - .5) * .09 * (hmap < .1)
rail = lambda c, w: np.sqrt(np.clip(1 - ((v - c) / w) ** 2, 0, 1))
for c in (.03, .97): hmap = np.maximum(hmap, rail(c, .03) * .95)
for c in (.105, .895):
    n = 32; bu = (u * n / 2 + .5) % 1 - .5; hmap = np.maximum(hmap, np.sqrt(np.clip(1 - ((bu * 2 / n) ** 2 + (v - c) ** 2) / .026 ** 2, 0, 1)) * .72)
hmap = np.clip(hmap, 0, 1)
def blur(a, s):
    k = np.exp(-.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2); k /= k.sum(); fr = np.fft.rfft(a, axis=1); K = np.zeros(W); K[:len(k)] = k; K = np.roll(K, -(len(k) // 2)); a = np.fft.irfft(fr * np.fft.rfft(K), W, axis=1)
    p = np.pad(a, ((3 * s, 3 * s), (0, 0)), "edge"); c = np.cumsum(np.zeros(1)); return sum(k[i] * p[i:i + H] for i in range(len(k)))
soft = blur(hmap, 2); gx = (np.roll(soft, -1, 1) - np.roll(soft, 1, 1)) * .5 * H; gy = np.gradient(soft, axis=0) * H; s = .055
n = np.stack([-gx * s, gy * s, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
ao = np.clip(1 - 1.5 * np.clip(blur(hmap, 9) - hmap + .02, 0, 1) - .9 * np.clip(blur(hmap, 26) - hmap, 0, 1), .12, 1)
o = sys.argv[-1]; png(o + "/relief-height.png", soft); png(o + "/relief-normal.png", n * .5 + .5); png(o + "/relief-ao.png", ao)
