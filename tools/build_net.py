"""Timetable, fares, stations, places and future lines -> OUT/net.js (everything the trip planner needs).

  python build_net.py WORK OUT

WORK: gtfs/*.txt, osm/ways.json, osm/wikicoords.json, osm/district.json, pois.json (see README.md). Then run build_walks.py
"""
import collections, csv, heapq, json, math, os, re, sys

WORK, OUT = sys.argv[1], sys.argv[2]
rows = lambda f: list(csv.DictReader(open(f'{WORK}/gtfs/{f}.txt', encoding='utf-8-sig')))
X = lambda lon: (float(lon) - 77.5929) * 108480
Z = lambda lat: -(float(lat) - 12.9757) * 110640
xz = lambda lat, lon: (X(lon), Z(lat))
sec = lambda t: sum(int(a) * b for a, b in zip(t.split(':'), (3600, 60, 1)))
dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])

# short names people use, and other spellings worth finding
SHORT = {'KGWA': 'Majestic', 'VSWA': 'Central College', 'VDSA': 'Vidhana Soudha', 'BRCS': 'City Railway Station', 'HSLI': 'Hosahalli', 'MAGR': 'MG Road', 'RVR': 'RV Road', 'ECTN': 'Konappana Agrahara', 'BMSD': 'Bommasandra', 'HBGI': 'Hebbagodi', 'JPN': 'JP Nagar', 'KRMT': 'KR Market', 'NSPL': 'N.S. Palya', 'SGRC': 'S.G. Palya', 'IIMB': 'IIM Bilekahalli', 'NYHM': 'Nayandahalli', 'SPGD': 'Mantri Square', 'KVPR': 'Kuvempu Road', 'KRAM': 'KR Pura', 'WHTM': 'Whitefield', 'SVRD': 'SV Road', 'UWVL': 'Hopefarm', 'RRRN': 'Rajarajeshwari Nagar'}
ALIAS = {'KGWA': 'Kempegowda|Kempegowda Bus Station|KBS|Mejestic', 'BRCS': 'KSR Bengaluru|SBC|City Railway|Bangalore City Station|Railway Station', 'VDSA': 'Vidhana Soudha|High Court|Ambedkar', 'MAGR': 'M G Road|Brigade Road|Church Street|Plaza Theatre', 'RVR': 'R V Road', 'KRMT': 'K R Market|City Market|Krishna Rajendra Market', 'JPN': 'J P Nagar', 'SPGD': 'Sampige Road|Mantri Mall|Malleshwaram|Malleswaram', 'ECTN': 'Infosys|Electronic City Infosys', 'ETCT': 'Electronics City|E City|Ecity', 'BMSD': 'Delta Electronics|Biocon', 'ITPL': 'ITPL|International Tech Park|ITPB|Tech Park Whitefield', 'WHTM': 'Kadugodi|White field', 'KRAM': 'K R Pura|KR Puram|Krishnarajapuram|Tin Factory', 'JTPM': 'Tin Factory', 'SBJT': 'Silk Board', 'IIMB': 'IIM Bangalore|IIMB|Bannerghatta Road', 'SGRC': 'SG Palya|Suddagunte Palya|Tavarekere|Christ University|Koramangala', 'NSPL': 'NS Palya|JP Nagar 4th Phase', 'GTGR': 'Gottigere|Bannerghatta', 'BIET': 'BIEC|International Exhibition Centre', 'YPM': 'Yeshwanthpur|Yeswanthpur', 'YPI': 'Yeshwantpur Industry', 'MYRD': 'Mysuru Road', 'IDN': 'Indira Nagar|100 Feet Road', 'HLRU': 'Ulsoor|Halasur', 'SVRD': 'Swami Vivekananda Road|Old Madras Road', 'RRRN': 'RR Nagar|Rajarajeshwarinagar', 'NYHM': 'Pantharapalya|Nayandanahalli', 'MLSD': 'Kengeri Bus Terminal|Mailasandra', 'CBPK': 'Cubbon Park|Chinnaswamy Stadium', 'APTS': 'Anjanapura', 'JDHP': 'Jayadeva', 'HSLI': 'Balagangadharanatha', 'LBGH': 'Lal Bagh|Lalbagh Botanical Garden', 'BSNK': 'Banashankri|BSK', 'SECE': 'South End', 'KVPR': 'MKK Road', 'MDVP': 'Mahadevapura', 'DKIA': 'Hoodi Junction', 'HSKR': 'Veerasandra', 'OFDC': 'Garvebhavi Palya', 'PUTH': 'Yelachenahalli', 'CKPE': 'Chikpet|Chickpet|Chikpete'}
LINES = {'PURPLE': ('Purple', 'ನೇರಳೆ', '#a0308a'), 'GREEN': ('Green', 'ಹಸಿರು', '#12a84a'), 'YELLOW': ('Yellow', 'ಹಳದಿ', '#ffd21a'), 'PINK': ('Pink', 'ಗುಲಾಬಿ', '#ff5fb0')}


def simplify(p, e):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; L = dist(a, b)
    d = [abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L if L > 1 else dist(q, a) for q in p[1:-1]]
    k = max(range(len(d)), key=d.__getitem__)
    return simplify(p[:k + 2], e)[:-1] + simplify(p[k + 1:], e) if d[k] > e else [a, b]


stops = {s['stop_id']: s for s in rows('stops')}; par = lambda i: stops[i]['parent_station'] or i
trips = {t['trip_id']: t for t in rows('trips')}; kn = {r['record_id']: r['translation'] for r in rows('translations') if r['table_name'] == 'stops' and r['language'] == 'kn'}
kn['BIET'] = 'ಮಾದಾವರ'  # as on the sign at the station; the feed leaves out two long vowels
level = {l['level_id']: float(l['level_index']) for l in rows('levels')}
under = {par(s['stop_id']) for s in stops.values() if s['platform_code'] and level.get(s['level_id'], 1) < 0}
times = collections.defaultdict(list)
for r in rows('stop_times'): times[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], sec(r['arrival_time']), sec(r['departure_time'])))
for l in times.values(): l.sort()

# the timetable file leaves out the last train when the gap between trains does not divide evenly. data/last_trains.json has BMRCL's own first and last times
for kind, line, a, b, first, last, every in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data/last_trains.json')))['ends']:
    ends = sorted((l[0][2], t) for t, l in times.items() if (trips[t]['service_id'], trips[t]['route_id'], par(l[0][1]), par(l[-1][1])) == (kind, line, a, b))
    if ends[0][0] != sec(first + ':00'): print('first train differs from BMRCL:', kind, line, a, ends[0][0] / 3600, first)
    z, t = ends[-1]; late = sec(last + ':00') - z
    if late < 0: print('last train is later than BMRCL says:', kind, line, a, z / 3600, last)
    if late <= 0: continue
    print('last train', kind, line, a, last, 'added' if late >= every * 30 else f'moved by {late // 60} min')
    moved = [(n, s, p + late, q + late) for n, s, p, q in times[t]]
    if late >= every * 30: t += '+'; trips[t] = trips[t[:-1]]
    times[t] = moved

# stations in line order, so an index is stable to read
order, line_st = {}, {}
for k in LINES:
    longest = max((l for t, l in times.items() if trips[t]['route_id'] == k and trips[t]['direction_id'] == '0'), key=len)
    line_st[k] = [par(s[1]) for s in longest]
    for s in line_st[k]: order.setdefault(s, len(order))
st = [[s, SHORT.get(s, stops[s]['stop_name']), stops[s]['stop_name'], kn.get(s, ''), round(X(stops[s]['stop_lon'])), round(Z(stops[s]['stop_lat'])), 0, ALIAS.get(s, '')] for s in order]

pats, svc = {}, collections.defaultdict(lambda: collections.defaultdict(list))
for t, l in times.items():
    z = l[0][3]; k = (trips[t]['route_id'], trips[t]['direction_id'], tuple((s, a - z, d - z) for _, s, a, d in l)); svc[trips[t]['service_id']][pats.setdefault(k, len(pats))].append(z)
pat = [dict(l=k[0], dir=1 if line_st[k[0]].index(par(k[2][-1][0])) > line_st[k[0]].index(par(k[2][0][0])) else -1, s=[order[par(x[0])] for x in k[2]], pf=''.join(stops[x[0]]['platform_code'] or '?' for x in k[2]), a=[x[1] for x in k[2]], d=[x[2] for x in k[2]]) for k in pats]
service = {s: [sorted(v.get(i, [])) for i in range(len(pat))] for s, v in svc.items()}
exceptions = {r['date']: r['service_id'] for r in rows('calendar_dates') if r['exception_type'] == '1'}
n = len(st); fares = [['0'] * n for _ in range(n)]
for r in rows('fare_rules'): fares[order[par(r['origin_id'])]][order[par(r['destination_id'])]] = r['fare_id'][5]
missing = sum(f == '0' for i, r in enumerate(fares) for j, f in enumerate(r) if i != j)

# track of each line, with the stretches that run in a tunnel (from OpenStreetMap) as shares of its length
ways = json.load(open(f'{WORK}/osm/ways.json'))['elements']; name = lambda e: e['tags'].get('name') or ''
tun = set()
for e in ways:
    if e['tags'].get('tunnel') == 'yes' and e['tags'].get('railway') == 'subway' and 'Pink' not in name(e):
        g = [xz(p['lat'], p['lon']) for p in e['geometry']]
        for a, b in zip(g, g[1:]):
            m = max(1, int(dist(a, b) / 15)); tun |= {(round((a[0] + (b[0] - a[0]) * i / m) / 25), round((a[1] + (b[1] - a[1]) * i / m) / 25)) for i in range(m + 1)}
in_tun = lambda p: any((round(p[0] / 25) + i, round(p[1] / 25) + j) in tun for i in (-1, 0, 1) for j in (-1, 0, 1))
shapes = collections.defaultdict(list)
for r in rows('shapes'): shapes[r['shape_id']].append((int(r['shape_pt_sequence']), X(r['shape_pt_lon']), Z(r['shape_pt_lat'])))
# behind the last stations the trains drive on to turn around. The timetable's lines end at the platform; OpenStreetMap has the tracks behind it
TRACK = []
for e in json.load(open(f'{WORK}/osm/ways.json'))['elements']:
    if e.get('tags', {}).get('railway') != 'subway' or e['tags'].get('service') or 'geometry' not in e: continue
    g = [xz(p['lat'], p['lon']) for p in e['geometry']]
    for a, b in zip(g, g[1:]): m = max(1, int(dist(a, b) / 4)); TRACK += [(a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m) for i in range(m + 1)]
def tail(p, c, by=310):
    """on from the end of path p, in the middle between the two real tracks, until `by` metres behind c, the middle of the last station. Where the tracks end sooner it goes straight on"""
    q, b = p[-1], p[-2]; d = dist(q, b); u = way = ((q[0] - b[0]) / d, (q[1] - b[1]) / d); o = [(q[0] - u[0] * 20, q[1] - u[1] * 20), (q[0] - u[0] * 10, q[1] - u[1] * 10), q]; run = real = 0; go = by + (c[0] - q[0]) * u[0] + (c[1] - q[1]) * u[1]
    while run < go:
        step = min(10, go - run); run += step; g = (q[0] + u[0] * step, q[1] + u[1] * step)
        side = [s for r in TRACK if abs(r[0] - g[0]) < 9 > abs(r[1] - g[1]) and abs((r[0] - g[0]) * u[0] + (r[1] - g[1]) * u[1]) < 4 and abs(s := (r[1] - g[1]) * u[0] - (r[0] - g[0]) * u[1]) < 7]
        if side: s = max(-1.2, min(1.2, (min(side) + max(side)) / 2)); g = (g[0] - u[1] * s, g[1] + u[0] * s); real = run
        d = dist(g, q); u = (u[0] * .55 + (g[0] - q[0]) / d * .45, u[1] * .55 + (g[1] - q[1]) / d * .45); d = math.hypot(*u); u = (u[0] / d, u[1] / d); q = g; o.append(g)
    for _ in range(60): o = o[:3] + [((o[i - 1][0] + o[i][0] * 2 + o[i + 1][0]) / 4, (o[i - 1][1] + o[i][1] * 2 + o[i + 1][1]) / 4) for i in range(3, len(o) - 1)] + o[-1:]
    return o[3:], round(real)


lines, elevated, axes, behind = {}, [], [], {}
for k, (nm, k2, col) in LINES.items():
    sid = max(sorted({t['shape_id'] for t in trips.values() if t['route_id'] == k and t['direction_id'] == '0'}), key=lambda s: len(shapes[s])); p = [q[1:] for q in sorted(shapes[sid])]; p = simplify(p, 1.2)
    dense, L = [], 0.0
    for a, b in zip(p, p[1:]):
        d = dist(a, b); m = max(1, int(d / 20))
        for i in range(m): dense.append((L + d * i / m, (a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m)))
        L += d
    ug, on = [], None
    for d, q in dense:
        u = in_tun(q)
        if u and on is None: on = d
        if not u and on is not None:
            if d - on > 300: ug.append([round(on / L, 4), round(d / L, 4)])
            on = None
    # close small holes between tunnel pieces
    i = 0
    while i < len(ug) - 1:
        if (ug[i + 1][0] - ug[i][1]) * L < 400: ug[i][1] = ug.pop(i + 1)[1]
        else: i += 1
    for s in line_st[k]:
        c = xz(stops[s]['stop_lat'], stops[s]['stop_lon']); d = min(dense, key=lambda q: dist(q[1], c))[0] / L
        if any(a < d < b for a, b in ug): under.add(s)
    lines[k] = dict(name=nm, kn=k2, c=col, st=[order[s] for s in line_st[k]], path=[round(v) for q in p for v in q], ug=ug)
    ends = [xz(stops[line_st[k][i]]['stop_lat'], stops[line_st[k][i]]['stop_lon']) for i in (0, -1)]
    if dist(ends[0], p[0]) > dist(ends[1], p[0]): ends.reverse()
    (t0, r0), (t1, r1) = tail(p[::-1], ends[0]), tail(p, ends[1]); behind[p[0]] = t0; behind[p[-1]] = t1
    lines[k]['tail'] = [[round(v, 1) for q in t[1::2] for v in q] for t in (t0, t1)]; print(k, 'turning tracks', len(t0) * 10, 'and', len(t1) * 10, 'm, on real ones for', r0, 'and', r1, 'm')
    run = []
    for d, q in dense:
        if any(a - .002 < d / L < b + .002 for a, b in ug):
            if len(run) > 1: elevated.append(run)
            run = []
        else: run.append(q)
    if len(run) > 1: elevated.append(run)
    whole = [*t0[1::2][::-1], *(q for _, q in dense), *t1[1::2]] # a point every 20 m, with the turning tracks
    for s in line_st[k]:
        if s in under: continue
        c = xz(stops[s]['stop_lat'], stops[s]['stop_lon']); i = min(range(len(whole)), key=lambda i: dist(whole[i], c)); axes.append(whole[max(0, i - 4):i + 5])
    print(k, len(line_st[k]), 'stations', round(L / 1000, 1), 'km, tunnel', [f'{a * L / 1000:.1f}-{b * L / 1000:.1f}' for a, b in ug], 'underground stops', [s for s in line_st[k] if s in under])
for s in st: s[6] = int(s[0] in under)
# ways in and out: station, letter, x, z, what the sign says, wheelchair access (1 yes, 2 no, 0 not known).
# The timetable has the positions. The signs ("B: Chinnaswamy Stadium") are in OpenStreetMap, at the same spots
signs = [(' '.join(r[4].split()), xz(r[5], r[6])) for r in json.load(open(f'{WORK}/pois.json')) if r[3] == 'subway_entrance']; ent = []
for s in stops.values():
    if s['location_type'] != '2' or s['parent_station'] not in order: continue
    p = xz(s['stop_lat'], s['stop_lon']); own = s['stop_name'].rsplit(' ', 1)[-1]; own = own if len(own) < 3 else ''; side = ''
    for text, q in sorted(signs, key=lambda g: dist(g[1], p))[:4]:
        m = re.match(r'([A-Z]\d?)\s*(?::|$)[\s,]*(.*)$', text); letter, t = (m[1], m[2]) if m else ('', text)
        if dist(q, p) < 6 or letter and letter == own and dist(q, p) < 40: own = letter or own; side = t; break
    if 'emergency' in side.lower(): continue
    side = re.sub(r'\bStn\.?(?= |$)', 'Station', re.sub(r'( L-1)?( side)?$', '', side, flags=re.I)).replace(' stage', ' Stage')
    ent.append([order[s['parent_station']], own, round(p[0]), round(p[1]), '' if 'Station Entrance' in side else side, int(s['wheelchair_boarding'] or 0)])
# Exits checked by hand on OpenStreetMap (data/exits.json). The timetable marks doors and lifts of foot bridges as if they were exits.
# Here one letter is one exit, and what counts is where it comes down to the street: "ends", each with the way from the station door
known = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'exits.json'), encoding='utf-8')); extra = {}
for code, f in known.items():
    s = order[code]; old = [e for e in ent if e[0] == s]; gone = []
    def find(d):
        l = [e for e in old if d == '*' or e[1] == d or isinstance(d, list) and dist(e[2:4], xz(*d)) < 4]
        if not l: sys.exit(f'exits.json: {code} has no exit {d!r}')
        return l
    for d in f.get('drop', []): gone += [e for e in find(d) if e not in gone]
    for e, v in [(e, v) for d, v in f.get('set', []) for e in find(d)]:  # another letter or sign for one that is in the right place
        e[1] = v.get('letter', e[1]); e[4] = v.get('sign', e[4])
        if v.get('shut'): extra[id(e)] = dict(shut=1)
    ent = [e for e in ent if e not in gone]
    for g, x in enumerate(f.get('exits', [])):
        for w in x['ends']:
            p = [xz(*q) for q in w['p']]; lift = w.get('lift') or x.get('lift') or x.get('only') == 'lift'; was = min((e for e in gone if e[1] == x.get('letter', '') or dist(e[2:4], p[-1]) < 12), key=lambda e: dist(e[2:4], p[-1]), default=None)
            e = [s, x.get('letter', ''), round(p[-1][0]), round(p[-1][1]), w.get('sign') or x.get('sign', ''), 1 if lift else was[5] if was and len(p) == 1 else 0]; ent.append(e)
            o = {k: v for k, v in dict(g=f'{code}{g}', r=x.get('over'), only=x.get('only'), far=w.get('far')).items() if v}
            if len(p) > 1: o.update(p=[round(v) for q in p for v in q], down=w.get('down', 1), **({'lift': 1} if w.get('lift') else {}))
            if len(o) > 1: extra[id(e)] = o
ent.sort(key=lambda e: (e[0], e[1] or '~', extra.get(id(e), {}).get('far', 0), e[4]))
over = [dict(k=k, **extra[id(e)]) for k, e in enumerate(ent) if id(e) in extra]

# future lines: loose map pieces, two tracks each -> one clean line from end to end
def stitch(pick, a, b, eps=6):
    N, adj, ends = {}, collections.defaultdict(list), []; node = lambda q: N.setdefault((round(q[0], 1), round(q[1], 1)), len(N))
    for e in ways:
        if not pick(e): continue
        g = [node(xz(p['lat'], p['lon'])) for p in e['geometry']]; ends += [g[0], g[-1]]
        P = list(N)
        for u, v in zip(g, g[1:]): d = dist(P[u], P[v]); adj[u].append((v, d)); adj[v].append((u, d))
    P = list(N)
    for u in set(ends):
        for v in range(len(P)):
            d = dist(P[u], P[v])
            if u != v and d < 260: adj[u].append((v, d * 3 + 4)); adj[v].append((u, d * 3 + 4))
    s, t = (min(range(len(P)), key=lambda i: dist(P[i], xz(*q))) for q in (a, b)); D, prev, H = {s: 0}, {}, [(0, s)]
    while H:
        d, u = heapq.heappop(H)
        if u == t: break
        if d > D[u]: continue
        for v, w in adj[u]:
            if d + w < D.get(v, 1e18): D[v] = d + w; prev[v] = u; heapq.heappush(H, (d + w, v))
    out = [t]
    while out[-1] != s: out.append(prev[out[-1]])
    p = [P[i] for i in reversed(out)]; L = sum(dist(u, v) for u, v in zip(p, p[1:])); q = simplify(p, eps); return [round(v) for r in q for v in r], L / 1000

W = json.load(open(f'{WORK}/osm/wikicoords.json')); POI = {r[4]: r[5:7] for r in json.load(open(f'{WORK}/pois.json')) if r[3] == 'subway'}; MG = stops['MAGR']
wc = lambda n: next((v for k, v in W.items() if k.startswith(n) and v), None) or next((v for k, v in POI.items() if k.startswith(n)), None) or ((float(MG['stop_lat']), float(MG['stop_lon'])) if n.startswith('Mahatma') else None)
PINK = ['Dairy Circle', 'Lakkasandra', 'Langford Town', 'National Military School', 'MG Road@Mahatma Gandhi', 'Shivajinagar', 'Cantonment@Cantonment Railway', 'Pottery Town', 'Tannery Road', 'Venkateshpura', 'KG Halli@Kadugundanahalli', 'Nagawara']
BLUE_A = ['Central Silk Board', 'HSR Layout', 'Agara', 'Ibbaluru', 'Bellandur', 'Devarabeesanahalli@Kadubeesanahalli', 'Kadubeesanahalli@Kodibeesanahalli', 'Marathahalli', 'ISRO', 'Doddanekundi', 'DRDO Sports Complex', 'Saraswathi Nagara@Sarasvathi', 'KR Pura@Krishnarajapura']
BLUE_B = ['Kasturi Nagara@Kasturinagara', 'Horamavu', 'HRBR Layout', 'Kalyana Nagara@Kalyan Nagar', 'HBR Layout', 'Nagawara', 'Veerannapalya', 'Hebbala', 'Kodigehalli', 'Jakkur Cross', 'Yelahanka', 'Bagalur Cross', 'Doddajala', 'Airport City', 'Airport@KIAL Terminals']
def named(L):
    out = []
    for s in L:
        show, key = (s.split('@') + [s])[:2]; c = wc(key)
        if c: x, z = xz(*c); out.append([show, round(x), round(z)])
        else: print('  no position for', s)
    return out
has = lambda *k: lambda e: any(w in name(e) for w in k)
FUT = [('PINK', 'Pink', '#ff5fb0', 'S.G. Palya to Nagawara', 12, 2027, has('Pink Line'), (12.9299, 77.6005), (13.0439, 77.6263), PINK),
       ('BLUE', 'Blue', '#4a97ff', 'Silk Board to KR Pura', 13, 2027, has('Phase 2A', 'Phase 2B'), (12.9168, 77.6207), (13.0001, 77.6795), BLUE_A),
       ('BLUE', 'Blue', '#4a97ff', 'KR Pura to the airport', 16, 2028, has('Phase 2A', 'Phase 2B'), (13.0001, 77.6795), (13.1981, 77.7133), BLUE_B),
       ('ORANGE', 'Orange', '#ff8a2b', 'Kempapura to N.S. Palya', 22, 2030, has('Orange'), (12.9131, 77.5998), (13.0434, 77.608), []),
       ('GREY', 'Grey', '#b6bfc6', 'Hosahalli to Kadabagere', 9, 2030, has('Hosahalli', 'Orange'), (12.9734, 77.5394), (12.986, 77.4468), []),
       ('RED', 'Red', '#ff4d45', 'Hebbal to Sarjapura', 28, 2030, has('Sarjapur'), (13.0415, 77.5979), (12.8485, 77.7824), [])]
fut = []
for k, nm, col, what, cnt, year, pick, a, b, L in FUT:
    p, km = stitch(pick, a, b); fut.append(dict(k=k, name=nm, c=col, what=what, n=cnt, year=year, km=round(km, 1), path=p, st=named(L))); print('future', nm, what, round(km, 1), 'km', len(p) // 2, 'points')

# places people search for
KIND = {'mall': 'Mall', 'hospital': 'Hospital', 'university': 'College', 'college': 'College', 'stadium': 'Stadium', 'museum': 'Museum', 'attraction': 'Sight', 'bus_station': 'Bus station', 'station': 'Railway station', 'theatre': 'Theatre', 'cinema': 'Cinema', 'park': 'Park', 'garden': 'Park', 'marketplace': 'Market', 'it': 'Office', 'zoo': 'Sight', 'suburb': 'Area', 'quarter': 'Area', 'neighbourhood': 'Area', 'town': 'Area', 'village': 'Area'}
MUST = {'Park': r'park|garden|lake|udyan|vana\b|kere|bagh', 'Hospital': r'hospital|institute|medical|nursing|health', 'College': r'college|universit|institute|school of|academy|iis|iim|iiit', 'Railway station': r'railway|station|cantonment|halt', 'Bus station': r'.', 'Office': r'park|tech|campus|centre|center|infosys|wipro|tower|solutions|software|labs|systems'}
C = [xz(stops[s]['stop_lat'], stops[s]['stop_lon']) for s in order]; near = lambda p: min(dist(p, c) for c in C); names = {re.sub(r'[^a-z0-9]', '', v.lower()) for s in st for v in (s[1], s[2])}
cand = [['Kempegowda International Airport', 'Airport', *map(round, xz(13.1989, 77.7068)), 'airport', 'Bangalore Airport|Bengaluru Airport|BLR|KIA|KIAL']]
EXTRA = [('Lalbagh Glass House', 'Sight', 12.9497, 77.5846, 'Lalbagh'), ('Cubbon Park', 'Park', 12.9763, 77.5929, ''), ('Vidhana Soudha', 'Sight', 12.9796, 77.5907, ''), ('Bangalore Palace', 'Sight', 12.9987, 77.5921, 'Bengaluru Palace'), ('ISKCON Temple', 'Temple', 13.0098, 77.5511, ''), ('UB City', 'Mall', 12.9716, 77.5961, ''), ('Commercial Street', 'Market', 12.9822, 77.6083, ''), ('Brigade Road', 'Market', 12.9719, 77.6070, ''), ('Church Street', 'Market', 12.9750, 77.6047, ''), ('Manyata Tech Park', 'Office', 13.0475, 77.6210, 'Manyatha'), ('Bannerghatta National Park', 'Sight', 12.8003, 77.5775, 'Zoo'), ('Bull Temple', 'Temple', 12.9428, 77.5681, 'Basavanagudi'), ('Koramangala', 'Area', 12.9352, 77.6245, ''), ('HSR Layout', 'Area', 12.9116, 77.6389, ''), ('Marathahalli', 'Area', 12.9569, 77.7011, ''), ('Hebbal', 'Area', 13.0358, 77.5970, ''), ('Bellandur', 'Area', 12.9304, 77.6784, ''), ('Infosys Campus', 'Office', 12.8504, 77.6640, 'Infosys')]
for nm, k, la, lo, al in EXTRA: cand.append([nm, k, *map(round, xz(la, lo)), '', al])
seen = [(re.sub(r'[^a-z0-9]', '', c[0].lower()), c[2], c[3]) for c in cand]; count = collections.Counter()
pri = {'Area': 0, 'Railway station': 1, 'Mall': 1}
for l, z, cl, sub, nm, la, lo, rank in sorted(json.load(open(f'{WORK}/pois.json')), key=lambda r: (pri.get(KIND.get(r[3] or r[2]), 2), r[7])):
    k = KIND.get(sub) or (KIND.get(cl) if l == 'place' else None)
    if not k or (sub == 'station' and cl != 'railway'): continue
    nm = re.sub(r',? (Bangalore|Bengaluru)( Urban| Rural)?$', '', nm.strip()); key = re.sub(r'[^a-z0-9]', '', nm.lower()); x, zz = xz(la, lo); far = near((x, zz))
    if len(nm) < 4 or len(nm) > 48 or not key or 'metro' in key or k in MUST and not re.search(MUST[k], nm, re.I) or far > (18000 if k == 'Area' else 3000) or (k in ('Area', 'Railway station') and key in names): continue
    if any(o[0].rstrip('u') == key.rstrip('u') and dist(o[1:], (x, zz)) < (3000 if k == 'Area' else 900) for o in seen): continue     # Bellandur and Bellanduru are one place
    seen.append((key, x, zz)); cand.append([nm, k, round(x), round(zz), '', '']); count[k] += 1
places = [c[:4] if not c[4] and not c[5] else c for c in cand]
# a station also answers to the name of an area near it, unless that area is a place of its own too far to walk to: then the planner finds the best station for it
for s in st: s[7] = '|'.join(a for a in s[7].split('|') if a == 'KR Puram' or not any(p[1] == 'Area' and re.sub(r'[^a-z0-9]', '', p[0].lower()) == re.sub(r'[^a-z0-9]', '', a.lower()) and dist(p[2:4], s[4:6]) > 1200 for p in places))
print('places', len(places), dict(count))

# changing trains: seconds from one platform to the other, and where the platforms are. "floors" puts each platform on a level, "side" lists what
# you would pass from left to right on one level (a platform number, or a track as line letter + direction it runs in), "share" are two sides of one platform.
# From the station plans on Wikipedia and OpenStreetMap; the seconds are our estimate. An interchange that is not listed gets 180 seconds and no picture
CHANGE = {
    'KGWA': dict(t=240, floors={'1': 0, '2': 0, '3': -1, '4': -1}, side=[['1', 'P<', 'P>', '2'], ['G<', '3|4', 'G>']]),
    'RVR': dict(t=180, floors={'1': 0, '2': 0, '3': 0, '4': 0}, share=[['1', '3', 60]], side=[['4', 'Y<', 'Y>', '3|1', 'G<', 'G>', '2']]),
    'JDHP': dict(t=180, floors={'3': 1, '4': 1, '1': 0, '2': 0}, side=[['3', 'K<', 'K>', '4'], ['1', 'Y<', 'Y>', '2']]),
}

# the outline of the district (Bengaluru Urban), and which way its sides face
D = json.load(open(f'{WORK}/osm/district.json')); dist_line = [round(v) for q in simplify([xz(la, lo) for lo, la in D], 130) for v in q]; print('district outline', len(dist_line) // 2, 'points')

net = dict(feed=rows('feed_info')[0]['feed_version'], valid=rows('feed_info')[0]['feed_end_date'], st=st, lines=lines, pat=pat, svc=service, exceptions=exceptions, fares=''.join(map(''.join, fares)), change=CHANGE, ent=ent, over=over, places=places, fut=fut, district=dist_line)
js = 'window.METRO_NET=' + json.dumps(net, separators=(',', ':'), ensure_ascii=False); open(f'{OUT}/net.js', 'w', encoding='utf-8').write(js)
def longer(r, by=140):
    """the ground is kept free beyond both ends as well: under the turning tracks, and a little on the way into a tunnel"""
    end = lambda a, b: behind.get(tuple(a)) or [[a[0] + (a[0] - b[0]) * by / dist(a, b), a[1] + (a[1] - b[1]) * by / dist(a, b)]]
    return [*end(r[0], r[min(2, len(r) - 1)])[::-1], *r, *end(r[-1], r[max(-3, -len(r))])]


json.dump(dict(elevated=[longer(r) for r in elevated], station_axes=axes, exits=[e[2:4] for e in ent], bridges=[[o['p'][i:i + 2] for i in range(0, len(o['p']), 2)] for o in over if 'p' in o]), open(f'{WORK}/net.json', 'w'))
print('stations', n, 'patterns', len(pat), 'trips', {s: sum(map(len, v)) for s, v in service.items()}, 'fares missing', missing, 'entrances', len(ent), 'size KB', len(js.encode()) // 1000)
