#!/usr/bin/env python3
"""Future lines: puts every planned station on its line and adds how far the work is.
Reads tools/data/osm_planned.json (OpenStreetMap, stations tagged proposed or under construction, 23 Dec 2026)
and rewrites the "fut" part of public/data/bangalore/net.json.   python3 -I tools/build_future.py"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
NET = os.path.join(HERE, '..', 'public', 'data', 'bangalore', 'net.json')

# name in the app: name in OpenStreetMap. In the order of travel
PINK = [('Dairy Circle',), ('Lakkasandra',), ('Langford Town',), ('National Military School', 'Rashtriya Military School Metro Station'),
        ('MG Road', 'Mahatma Gandhi Road'), ('Shivajinagar',), ('Cantonment',), ('Pottery Town',), ('Tannery Road',),
        ('Venkateshpura', 'Venkateshapura'), ('KG Halli', 'Kadugundanahalli'), ('Nagawara',)]
BLUE_A = [('Central Silk Board',), ('HSR Layout',), ('Agara', 'Agara Lake'), ('Ibbaluru', 'InMobi Ibbaluru'), ('Bellandur', 'Prestige Bellandur'),
          ('Devarabeesanahalli', 'Embassy Tech Village Kadubeesanahalli'), ('Kadubeesanahalli', 'Kodibisanahalli'), ('Marathahalli',), ('ISRO',),
          ('Doddanekundi', 'Doddanakundi'), ('DRDO Sports Complex', 'Bagmane DRDO Sports Complex'), ('Saraswathi Nagara', 'Saraswathi Nagar'),
          ('KR Pura', 'Krishnarajapuram')]
BLUE_B = [('Kasturi Nagara', 'Kasturinagara'), ('Horamavu',), ('HRBR Layout',), ('Kalyana Nagara', 'Kalyan Nagar'), ('HBR Layout',), ('Nagawara',),
          ('Veerannapalya',), ('Kempapura',), ('Hebbala', 'Hebbal'), ('Kodigehalli',), ('Jakkur Cross',), ('Yelahanka',), ('Bagalur Cross',),
          ('Doddajala',), ('Airport City',), ('Airport', 'KIAL Terminals')]
ORANGE = [('Kempapura',), ('Hebbala', 'Hebbal'), ('Nagashettyhalli',), ('BEL Circle',), ('Muthyala Nagar',), ('Peenya',), ('Kanteerava Nagar',),
          ('Freedom Fighters Colony', "Freedom Fighters' Colony"), ('Chowdeshwari Nagar', 'Chowdeshwari Nagara'), ('Sumanahalli Cross',),
          ('Nagarbhavi BDA Complex', 'BDA Complex Nagarbhavi'), ('Papareddypalya',), ('Vinayaka Layout',), ('Nagarbhavi Circle',),
          ('Mysore Road', 'Mysuru Road'), ('Dwaraka Nagar', 'Dwarka Nagar'), ('Hosakerehalli',), ('Kamakhya Junction',), ('Kadirenahalli',),
          ('JP Nagar',), ('JP Nagar 5th Phase',), ('N.S. Palya', 'JP Nagar 4th Phase')]
GREY = [('Hosahalli',), ('KHB Colony',), ('Kamakshipalya',), ('Sumanahalli Cross',), ('Sunkadakatte',), ('Herohalli',), ('Byadarahalli',),
        ('Kamath Layout',), ('Kadabagere',)]
RED = [('Hebbala', 'Hebbal'), ('Ganga Nagar',), ('Mekhri Circle',), ('Palace Guttahalli',), ('Golf Course', 'Bengaluru Golf Course'),
       ('Basaveshwara Circle',), ('KR Circle',), ('Town Hall',), ('Shanthi Nagar',), ('NIMHANS',), ('Dairy Circle',),
       ('Koramangala 2nd Block',), ('Koramangala 3rd Block',), ('Jakkasandra',), ('Agara',), ('Ibbaluru', 'Ibbalur'), ('Bellandur Gate',),
       ('Kaikondrahalli',), ('Doddakannelli', 'Doddakanelli'), ('Carmelaram',), ('Ambedkar Nagar',), ('Muthanallur Cross',), ('Dommasandra',),
       ('Sompura',), ('Kada Agrahara Road',), ('Sarjapura',), ('Sarjapura Terminal',)]

# stage: 1 planned, 2 approved, 3 being built, 4 being tested. done: percent built. asof: the day that was reported.
# open: [year, part of the year]. news: which sentence the card shows (src/i18n has the words)
FACTS = [
    dict(st=PINK, a='S.G. Palya', b='Nagawara', year=2027, open=[2027, 'mid'], stage=4, done=None, asof='2026-10-22', news='pink', under=1, km=13.8),
    dict(st=BLUE_A, a='Silk Board', b='KR Pura', year=2027, open=[2027, 'mid'], stage=4, done=87, asof='2026-10-22', news='blueA', km=19.8),
    dict(st=BLUE_B, a='KR Pura', b='Airport', year=2028, open=[2028, 'start'], stage=3, done=61.5, asof='2026-10-22', news='blueB', km=38.4),
    dict(st=ORANGE, a='Kempapura', b='N.S. Palya', year=2032, open=[2032, ''], stage=2, done=None, asof='2026-10-20', news='phase3', km=32.2),
    dict(st=GREY, a='Hosahalli', b='Kadabagere', year=2032, open=[2032, ''], stage=2, done=None, asof='2026-10-20', news='phase3', km=12.5),
    dict(st=RED, a='Hebbala', b='Sarjapura', year=2033, open=[2033, ''], stage=1, done=None, asof='2026-12-01', news='red', km=37.8),
]

net = json.load(open(NET, encoding='utf8'))
osm = []
for e in json.load(open(os.path.join(HERE, 'data', 'osm_planned.json'), encoding='utf8'))['elements']:
    t = e['tags']
    name = t.get('name', '').replace('(u/c)', '').replace('(Proposed)', '').strip()
    osm.append((name, (e['lon'] - 77.5929) * 108480, -(e['lat'] - 12.9757) * 110640))


def onto(p, x, z):
    """nearest point of the path: (distance, x, z, metres from the start)"""
    best, run = (1e9, 0, 0, 0), 0
    for i in range(0, len(p) - 2, 2):
        ax, az, bx, bz = p[i:i + 4]
        dx, dz = bx - ax, bz - az
        m = math.hypot(dx, dz) or 1
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (m * m)))
        r = math.hypot(ax + dx * t - x, az + dz * t - z)
        if r < best[0]:
            best = (r, ax + dx * t, az + dz * t, run + m * t)
        run += m
    return best


# the first part of the Blue Line ends at KR Pura station, whose place is already on the path of the second part: run the first path on to there
one, two = net['fut'][1]['path'], net['fut'][2]['path']
if math.hypot(one[-2] - two[0], one[-1] - two[1]) < 60:
    x, z = next((x, z) for n, x, z in osm if n == 'Krishnarajapuram')
    end = onto(two, x, z)
    run = 0
    for i in range(0, len(two) - 2, 2):
        run += math.hypot(two[i + 2] - two[i], two[i + 3] - two[i + 1])
        if run >= end[3]:
            break
        one += two[i + 2:i + 4]
    one += [round(end[1]), round(end[2])]

assert len(net['fut']) == len(FACTS), 'a line was added or has opened: FACTS has to be in the same order as FUTURE in build_net.py'
for f, q in zip(net['fut'], FACTS):
    st, last = [], None
    for names in q['st']:
        want = names[-1]
        hits = sorted((onto(f['path'], x, z) for n, x, z in osm if n == want), key=lambda b: b[0])
        assert hits and hits[0][0] < 60, (f['k'], names, hits[:1])
        r, x, z, s = hits[0]
        st.append([names[0], round(x), round(z)])
        assert last is None or abs(s - last) > 300, (names, s, last)
        last = s
    f.update({k: v for k, v in q.items() if k != 'st'})
    f['st'], f['n'] = st, len(st)
    f['what'] = f"{q['a']} to {q['b']}"
    print(f['k'], f['what'], len(st), 'stations', f['km'], 'km', f['year'])
json.dump(net, open(NET, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
