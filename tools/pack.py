"""Turns the .js data files that the other scripts write into the plain files the site loads.
python3 tools/pack.py FOLDER_WITH_JS public/data
net.json, buses.json, base.json: readable data. far.bin: large buildings of the whole city. roads.bin: its main roads. walks.bin, busways.bin: lines on the map.
city/: the detailed 2 km blocks.
Packs what is in the folder: after a new timetable that is only net, buses, walks and busways, and the city stays as it is."""
import base64, json, os, re, sys
A, O = sys.argv[1], sys.argv[2]; os.makedirs(O + '/city', exist_ok=True)
def js(n): return open(f'{A}/{n}.js', encoding='utf-8').read()
def obj(t): return json.loads(t[t.index('{'):].rstrip().rstrip(';'))
def write(n, d): open(f'{O}/{n}', 'wb').write(d)
def dump(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode()
there = lambda n: os.path.exists(f'{A}/{n}')
if there('net.js'): write('net.json', dump(obj(js('net'))))
if there('buses.js'): write('buses.json', dump(obj(js('buses'))))
if there('base.js'):
    b = obj(js('base')); write('far.bin', base64.b64decode(b['far'])); write('roads.bin', base64.b64decode(b['roads'])); write('base.json', dump({'blocks': b['blocks'], 'density': b['density']}))
for n in ('walks', 'busways'):
    if there(n + '.js'): write(n + '.bin', base64.b64decode(re.search(r'"([^"]*)"', js(n)).group(1)))
if there('city'):
    k = 0
    for f in sorted(os.listdir(A + '/city')):
        if not f.endswith('.js'): continue
        name, data = re.match(r'METRO_BLOCK\("([^"]+)","([^"]+)"', open(f'{A}/city/{f}').read()).groups(); write(f'city/{name}.bin', base64.b64decode(data)); k += 1
    print(k, 'city blocks')
