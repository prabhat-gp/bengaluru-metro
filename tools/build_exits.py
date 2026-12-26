# Exits of stations on pillars that the sources put under the tracks are moved to the side of the station, where a stair can stand.
# Last step, on the finished files:  python3 tools/build_exits.py public/data/bangalore
# Changes the positions in net.json and the first point of the walks in walks.bin. Running it again changes nothing.
import json, math, sys

out = sys.argv[1]
N = json.load(open(out + '/net.json', encoding='utf-8'))
B = json.load(open(out + '/buses.json', encoding='utf-8'))
raw = open(out + '/walks.bin', 'rb').read()
ST, ENT = N['st'], N['ent']
SIDE = 12  # metres from the middle of the tracks: just outside the wall of the station

# ---------- read the walks, as build_walks.py writes them: by station, first those to places, then those to bus stops ----------
by = [[] for _ in ST]
t, p = N['walk'], 0
for i in range(len(N['places'])):
    n = ord(t[p]) - 35
    for j in range(n):
        by[ord(t[p + 1 + j * 4]) - 35].append(i)
    p += 1 + n * 4
for q in B['stop']:
    by[q[0]].append(-1)
at = 0


def num():
    global at
    v = k = 0
    while True:
        c = raw[at]
        at += 1
        v |= (c & 127) << k
        k += 7
        if c < 128:
            return v


def step():
    v = num()
    return -(v + 1) // 2 if v & 1 else v // 2


walks = []
for l in by:
    done = []
    for _ in l:
        ref = num()
        same = num() if ref else 0
        n = num()
        q = done[-ref][:same] if ref else []
        x, z = q[-1] if q else (0, 0)
        for _ in range(n):
            x, z = x + step(), z + step()
            q.append((x, z))
        done.append(q)
    walks.append(done)
rest = raw[at:]  # the walks from a bus to the door start at a stop, not at an exit


# ---------- move the exits ----------
def track(path, x, z):  # nearest point of a line, and its direction there
    best = None
    for i in range(0, len(path) - 3, 2):
        ax, az, bx, bz = path[i : i + 4]
        dx, dz = bx - ax, bz - az
        L = math.hypot(dx, dz)
        if not L:
            continue
        u = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L / L))
        px, pz = ax + dx * u, az + dz * u
        d = math.hypot(x - px, z - pz)
        if not best or d < best[0]:
            best = d, px, pz, dx / L, dz / L
    return best


half = lambda v: math.floor(v / 2 + 0.5)
checked = {o['k'] for o in N['over'] if 'p' in o}
moved = 0
for k, e in enumerate(ENT):
    s, letter, x, z = e[:4]
    if ST[s][6] or k in checked:
        continue  # underground, or checked by hand
    d, px, pz, ux, uz = min(track(l['path'], x, z) for l in N['lines'].values() if s in l['st'])
    if d > SIDE - 1.5:
        continue
    side = -(x - px) * uz + (z - pz) * ux  # to the right of the line or to the left
    mine = [q for q in walks[s] if len(q) > 1 and math.hypot(q[0][0] * 2 - x, q[0][1] * 2 - z) < 3]
    if abs(side) < 3 and mine:  # in the very middle: the side most of its walks go to
        side = sum(math.copysign(1, -(q[1][0] * 2 - px) * uz + (q[1][1] * 2 - pz) * ux) for q in mine) or side
    here = [l['path'] for l in N['lines'].values() if s in l['st']]
    others = [o for j, o in enumerate(ENT) if o[0] == s and j != k]
    for f, a in [(f, a) for f in (1, -1) for a in (0, 11, -11, 22, -22)]:
        # clear of the tracks of every line, and not on top of another exit
        f *= math.copysign(SIDE, side or 1)
        nx, nz = px - uz * f + ux * a, pz + ux * f + uz * a
        if all(track(l, nx, nz)[0] > SIDE - 1 for l in here) and all(math.hypot(o[2] - nx, o[3] - nz) > 10 for o in others):
            break
    else:
        sys.exit(f'no room for exit {letter} of {ST[s][1]}')
    print(f'{ST[s][1]} {letter or "?"}: {d:.0f} m from the middle, now {min(track(l, nx, nz)[0] for l in here):.0f}')
    e[2], e[3] = round(nx), round(nz)
    for q in mine:
        q[0] = half(nx), half(nz)
    moved += 1

# ---------- write ----------
o = bytearray()


def put(v):
    while v > 127:
        o.append(v & 127 | 128)
        v >>= 7
    o.append(v)


zig = lambda v: v * 2 if v >= 0 else -v * 2 - 1
for l in walks:
    done = []
    for q in l:
        ref = same = 0
        for back, r in enumerate(reversed(done), 1):
            n = 0
            while n < len(r) and n < len(q) and r[n] == q[n]:
                n += 1
            if n > same:
                ref, same = back, n
        done.append(q)
        put(ref)
        if ref:
            put(same)
        put(len(q) - same)
        last = q[same - 1] if same else (0, 0)
        for v in q[same:]:
            put(zig(v[0] - last[0]))
            put(zig(v[1] - last[1]))
            last = v
new = bytes(o) + rest
if not moved and new != raw:
    sys.exit('the walks do not come out the same: nothing written')
open(out + '/walks.bin', 'wb').write(new)
json.dump(N, open(out + '/net.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(moved, 'exits moved,', len(raw), '->', len(new), 'bytes of walks')
