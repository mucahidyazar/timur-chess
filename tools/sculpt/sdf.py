"""Küçük bir SDF heykel aracı: parçaları birleştirir, yüzey ağını çıkarır, boya ve aşınmayı köşelere işler.
Eksenler: x sağ, y arka (figür -y yönüne bakar), z yukarı. Bir birim bir kare kenarıdır."""
import json, struct
import numpy as np

INF = 0.14
rng = np.random.default_rng(1405)
_N = rng.random((48, 48, 48)).astype(np.float32)

def noise(x, y, z, f=1.0):
    """Dikişsiz 3B değer gürültüsü, 0..1."""
    x, y, z = np.broadcast_arrays(x * f, y * f, z * f)
    xi, yi, zi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(z).astype(np.int32)
    u, v, w = x - xi, y - yi, z - zi
    u, v, w = u*u*(3-2*u), v*v*(3-2*v), w*w*(3-2*w)
    g = lambda a, b, c: _N[(xi+a) % 48, (yi+b) % 48, (zi+c) % 48]
    l = lambda a, b, t: a + (b - a) * t
    return l(l(l(g(0,0,0), g(1,0,0), u), l(g(0,1,0), g(1,1,0), u), v), l(l(g(0,0,1), g(1,0,1), u), l(g(0,1,1), g(1,1,1), u), v), w)

def fbm(x, y, z, f=1.0, o=3):
    s, a, t = 0, .5, 0
    for _ in range(o): s = s + a * noise(x, y, z, f); t += a; f *= 2.03; a *= .5
    return s / t

def rot(rx=0, ry=0, rz=0):
    a, b, c = np.radians([rx, ry, rz])
    X = np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]])
    Y = np.array([[np.cos(b),0,np.sin(b)],[0,1,0],[-np.sin(b),0,np.cos(b)]])
    Z = np.array([[np.cos(c),-np.sin(c),0],[np.sin(c),np.cos(c),0],[0,0,1]])
    return Z @ Y @ X

class Part:
    def __init__(self, f, lo, hi): self.f, self.lo, self.hi = f, np.array(lo, float), np.array(hi, float)

def _placed(f, c, half, r):
    c = np.array(c, float); half = np.array(half, float)
    if r is None: return Part(lambda x, y, z: f(x-c[0], y-c[1], z-c[2]), c-half, c+half)
    m = rot(*r); inv = m.T; e = np.abs(m) @ half
    def g(x, y, z):
        x, y, z = x-c[0], y-c[1], z-c[2]
        return f(*(inv[i,0]*x + inv[i,1]*y + inv[i,2]*z for i in range(3)))
    return Part(g, c-e, c+e)

def ell(c, r, rt=None):
    a, b, d = r
    def f(x, y, z):
        k0 = np.sqrt((x/a)**2 + (y/b)**2 + (z/d)**2); k1 = np.sqrt((x/a**2)**2 + (y/b**2)**2 + (z/d**2)**2)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return _placed(f, c, r, rt)
def ball(c, r): return ell(c, (r, r, r))
def box(c, h, rd=.01, rt=None):
    def f(x, y, z):
        q = [np.abs(v) - (k - rd) for v, k in zip((x, y, z), h)]
        o = np.sqrt(sum(np.maximum(v, 0)**2 for v in q)); return o + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - rd
    return _placed(f, c, h, rt)
def cyl(c, r, h, rd=.006, rt=None, r2=None):
    r2 = r if r2 is None else r2
    def f(x, y, z):
        R = r + (r2 - r) * np.clip((z + h) / (2*h), 0, 1)
        a, b = np.sqrt(x*x + y*y) - R + rd, np.abs(z) - h + rd
        return np.sqrt(np.maximum(a, 0)**2 + np.maximum(b, 0)**2) + np.minimum(np.maximum(a, b), 0) - rd
    m = max(r, r2); return _placed(f, c, (m, m, h), rt)
def torus(c, R, r, rt=None, fy=1.0):
    def f(x, y, z): return np.sqrt((np.sqrt(x*x + (y/fy)**2) - R)**2 + z*z) - r
    return _placed(f, c, (R+r, (R+r)*max(fy, 1), r), rt)
def cap(a, b, ra, rb=None): return chain([a, b], [ra, ra if rb is None else rb])
def chain(pts, rad):
    P = np.array(pts, float); R = list(rad) if hasattr(rad, "__len__") else [rad] * len(P)
    def f(x, y, z):
        d = np.float32(9)
        for i in range(len(P) - 1):
            a, ba = P[i], P[i+1] - P[i]; L = float(ba @ ba) + 1e-9
            px, py, pz = x-a[0], y-a[1], z-a[2]
            h = np.clip((px*ba[0] + py*ba[1] + pz*ba[2]) / L, 0, 1)
            d = np.minimum(d, np.sqrt((px-ba[0]*h)**2 + (py-ba[1]*h)**2 + (pz-ba[2]*h)**2) - (R[i] + (R[i+1]-R[i])*h))
        return d
    m = max(R); return Part(f, P.min(0) - m, P.max(0) + m)
def lathe(prof, c=(0,0,0), fy=1.0, rt=None):
    """prof: [(z, yarıçap)...] artan z. fy önden arkaya basıklık."""
    Z, R = np.array([p[0] for p in prof], float), np.array([p[1] for p in prof], float)
    slope = np.max(np.abs(np.diff(R) / np.maximum(np.diff(Z), 1e-4)).clip(0, 3)); k = 1 / np.sqrt(1 + min(slope, 1.2)**2)
    def f(x, y, z):
        d = (np.sqrt(x*x + (y/fy)**2) - np.interp(z, Z, R)) * k * min(1, fy + .1)
        return np.maximum(d, np.maximum(Z[0] - z, z - Z[-1]))
    m = R.max(); return _placed(f, c, (m, m*max(fy, 1), max(abs(Z[0]), abs(Z[-1]))), rt)

def lin(h):
    v = np.array([int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]); return np.where(v <= .04045, v/12.92, ((v+.055)/1.055)**2.4)

# Ayrıntı türü: gölgelendirici hangi ince dokuyu ekleyeceğini buradan bilir.
SKIN, CLOTH, METAL, WOOD, STONE, HAIR, LEATHER = range(7)
class Mat:
    def __init__(s, c, metal=0., rough=.8, kind=CLOTH, edge=None, pat=None, c2=None, m2=None, r2=None):
        s.c, s.metal, s.rough, s.kind = lin(c), metal, rough, kind
        s.edge = lin(edge) if edge else s.c * 1.7 + .02
        s.pat, s.c2, s.m2, s.r2 = pat, lin(c2) if c2 else s.c, metal if m2 is None else m2, rough if r2 is None else r2

class Sculpt:
    def __init__(s, lo, hi, h=.0068):
        s.h, s.lo = h, np.array(lo, float)
        s.n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1
        s.D = np.full(s.n, INF, np.float32); s.M = np.full(s.n, -1, np.int16); s.mats = []
        s.off, s.sc = np.zeros(3), 1.0
        s.ax = [(s.lo[i] + np.arange(s.n[i]) * h).astype(np.float32) for i in range(3)]
    def at(s, off=(0,0,0), sc=1.0):
        s.off, s.sc = np.array(off, float), sc; return s
    def add(s, part, mat, k=.008, disp=None, clip=None, sub=False, keep=False):
        lo, hi = part.lo * s.sc + s.off, part.hi * s.sc + s.off
        pad = INF * .5 + k
        a = np.clip(np.floor((lo - pad - s.lo) / s.h).astype(int), 0, s.n); b = np.clip(np.ceil((hi + pad - s.lo) / s.h).astype(int) + 1, 0, s.n)
        if np.any(b <= a): return s
        sl = tuple(slice(i, j) for i, j in zip(a, b))
        x, y, z = (((s.ax[i][sl[i]] - s.off[i]) / s.sc).reshape([-1 if j == i else 1 for j in range(3)]) for i in range(3))
        d = part.f(x, y, z)
        if disp is not None: d = d - disp(x, y, z)
        if clip is not None: d = np.maximum(d, clip(x, y, z))
        d = np.broadcast_to(d * s.sc, tuple(q.stop - q.start for q in sl)).astype(np.float32)
        D = s.D[sl]
        if sub:
            h = np.clip(.5 - .5 * (D + d) / k, 0, 1); s.D[sl] = D + (-d - D) * h + k * h * (1 - h)
            if mat is not None: s._mat(sl, (-d > D - .004) & (d < .02), mat)
            return s
        near = d < D
        h = np.clip(.5 + .5 * (D - d) / k, 0, 1); s.D[sl] = np.minimum(D + (d - D) * h - k * h * (1 - h), INF)
        if not keep: s._mat(sl, near, mat)
        return s
    def _mat(s, sl, mask, mat):
        if mat not in s.mats: s.mats.append(mat)
        M = s.M[sl]; M[mask] = s.mats.index(mat)
    def both(s, fn, mat, **kw):
        for sx in (-1, 1): s.add(fn(sx), mat, **kw)
        return s

    def sample(s, P, G=None):
        G = s.D if G is None else G
        q = np.clip((P - s.lo) / s.h, 0, s.n - 1.001); i = q.astype(int); f = (q - i).astype(np.float32); r = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = (f[:,0] if a else 1-f[:,0]) * (f[:,1] if b else 1-f[:,1]) * (f[:,2] if c else 1-f[:,2])
                    r = r + w * G[i[:,0]+a, i[:,1]+b, i[:,2]+c]
        return r

    def mesh(s):
        D = s.D; D[0], D[-1], D[:,0], D[:,-1], D[:,:,-1] = (INF,) * 5; D[:,:,0] = np.maximum(D[:,:,0], .001)
        S = D < 0; nx, ny, nz = S.shape
        cnt = np.zeros((nx-1, ny-1, nz-1), np.uint8)
        for a in (0,1):
            for b in (0,1):
                for c in (0,1): cnt += S[a:nx-1+a, b:ny-1+b, c:nz-1+c]
        act = np.argwhere((cnt > 0) & (cnt < 8)); idx = np.full(cnt.shape, -1, np.int32); idx[tuple(act.T)] = np.arange(len(act))
        acc, num = np.zeros((len(act), 3)), np.zeros(len(act))
        for ax in range(3):
            o = [i for i in range(3) if i != ax]
            for u in (0,1):
                for v in (0,1):
                    p = act.copy(); p[:, o[0]] += u; p[:, o[1]] += v; q = p.copy(); q[:, ax] += 1
                    d0, d1 = D[tuple(p.T)], D[tuple(q.T)]; m = (d0 < 0) != (d1 < 0)
                    t = np.where(m, d0 / np.where(m, d0 - d1, 1), 0); pt = p.astype(float); pt[:, ax] += t
                    acc[m] += pt[m]; num[m] += 1
        V = acc / num[:, None] * s.h + s.lo; F = []
        for ax in range(3):
            o = [(ax+1) % 3, (ax+2) % 3]; sl0 = [slice(1, -1)] * 3; sl0[ax] = slice(0, -1); sl1 = list(sl0); sl1[ax] = slice(1, None)
            A, B = S[tuple(sl0)], S[tuple(sl1)]
            for flip, mask in ((False, A & ~B), (True, ~A & B)):
                e = np.argwhere(mask); off = np.ones(3, int); off[ax] = 0; e = e + off
                def g(u, v): p = e.copy(); p[:, o[0]] -= u; p[:, o[1]] -= v; return idx[tuple(p.T)]
                q = np.stack([g(1,1), g(0,1), g(0,0), g(1,0)], 1); q = q[:, ::-1] if flip else q
                F += [q[:, [0,1,2]], q[:, [0,2,3]]]
        return V, np.concatenate(F)

    def finish(s, path):
        V, F = s.mesh(); e = s.h * 1.2; N = np.stack([s.sample(V + np.eye(3)[i]*e) - s.sample(V - np.eye(3)[i]*e) for i in range(3)], 1)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        ao = 0; tot = 0
        for t, w in ((.018, .30), (.04, .28), (.075, .24), (.12, .18)): ao = ao + w * np.clip((t - s.sample(V + N*t)) / t, 0, 1); tot += w
        ao = np.clip(1 - 1.25 * ao / tot, .1, 1); ao *= np.clip(.62 + V[:, 2] * 1.6, 0, 1)
        convex = np.clip((s.sample(V - N*.016) + .016) / .016 * 1.5, 0, 1)
        cavity = np.clip((.012 - s.sample(V + N*.012)) / .012 * 1.6, 0, 1)
        i = np.clip(np.rint((V - N*s.h*.6 - s.lo) / s.h).astype(int), 0, s.n - 1); M = s.M[tuple(i.T)]
        j = np.clip(np.rint((V - s.lo) / s.h).astype(int), 0, s.n - 1); M = np.where(M < 0, s.M[tuple(j.T)], M)
        x, y, z = V.T.astype(np.float32); C, ORM = np.zeros((len(V), 3)), np.zeros((len(V), 4)); big, fine = fbm(x, y, z, 9), fbm(x, y, z, 46, 2)
        for mi, m in enumerate(s.mats):
            w = M == mi
            if not w.any(): continue
            p = np.clip(m.pat(x[w], y[w], z[w]), 0, 1)[:, None] if m.pat else np.zeros((w.sum(), 1))
            c = m.c * (1 - p) + m.c2 * p; metal, rough = m.metal + (m.m2 - m.metal) * p[:,0], m.rough + (m.r2 - m.rough) * p[:,0]
            b, f, cv, ed = big[w], fine[w], cavity[w], convex[w]
            c = c * (.74 + .52 * b)[:, None] * (.86 + .28 * f)[:, None]                  # el boyası dalgalanması
            dry = np.clip(ed * 1.25 - .25 + (f - .5) * .9, 0, 1) * (.55 if m.metal > .5 else .42) # kuru fırça: çıkıntılar açılır
            c = c + (np.where(p > .5, m.c2 * 1.5, m.edge) - c) * dry[:, None]
            grime = np.clip(cv * (.75 + .5 * b), 0, 1)
            c = c * (1 - .78 * grime)[:, None]                                           # koyu yıkama: oyuklar kararır
            rough = np.clip(rough + .22 * grime + (b - .5) * .22 - .12 * dry, .12, 1); metal = metal * (1 - .55 * grime)
            C[w] = c; ORM[w] = np.stack([ao[w], rough, metal, np.full(w.sum(), m.kind / 8)], 1)
        write_glb(path, V, N, C, ORM, F); print(path, len(V), "köşe", len(F), "üçgen", flush=True)

def write_glb(path, V, N, C, O, F):
    q = lambda A: np.stack([A[:,0], A[:,2], -A[:,1]], 1).astype("<f4")
    u8 = lambda A: np.clip(np.rint(A * 255), 0, 255).astype(np.uint8)
    bufs = [q(V).tobytes(), q(N).tobytes(), np.clip(np.rint(np.c_[C, np.ones(len(C))] * 65535), 0, 65535).astype("<u2").tobytes(), u8(O).tobytes(), F.astype("<u4").tobytes()]
    views, off = [], 0
    for b in bufs: views.append({"buffer": 0, "byteOffset": off, "byteLength": len(b)}); off += len(b)
    P = q(V); acc = lambda v, t, n, ty, **k: {"bufferView": v, "componentType": t, "count": n, "type": ty, **k}
    js = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}], "buffers": [{"byteLength": off}], "bufferViews": views,
      "materials": [{"name": "figure", "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": .8}}],
      "accessors": [acc(0, 5126, len(V), "VEC3", min=P.min(0).tolist(), max=P.max(0).tolist()), acc(1, 5126, len(V), "VEC3"), acc(2, 5123, len(V), "VEC4", normalized=True), acc(3, 5121, len(V), "VEC4", normalized=True), acc(4, 5125, F.size, "SCALAR")],
      "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2, "_ORM": 3}, "indices": 4, "material": 0}]}]}
    j = json.dumps(js).encode(); j += b" " * (-len(j) % 4); b = b"".join(bufs); b += b"\0" * (-len(b) % 4)
    with open(path, "wb") as fp: fp.write(struct.pack("<III", 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(b), 0x004E4942) + b)
