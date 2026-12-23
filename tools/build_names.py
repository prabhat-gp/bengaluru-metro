# Fills in the Kannada and Hindi names of areas in public/data/names.json. Run it after build_map.py:
#   python3 tools/build_names.py public/data
# 1. Names made of known words (data/words_kn_hi.txt): "Jayanagar 4th Block", "HMT Layout".
# 2. Names the open map has in Kannada: kept when they sound like the English name, and written in Devanagari for Hindi.
# The rest stays in English. Running it twice changes nothing.
import json, os, re, sys

out = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
rows = json.load(open(out + '/names.json', encoding='utf-8'))
W = {}
for l in open(here + '/data/words_kn_hi.txt', encoding='utf-8'):
    if l.strip() and l[0] != '#':
        en, kn, hi = l.rstrip('\n').split('|')
        W[en] = kn, hi
LETTER = dict(
    zip(
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        zip(
            'ಎ ಬಿ ಸಿ ಡಿ ಇ ಎಫ್ ಜಿ ಎಚ್ ಐ ಜೆ ಕೆ ಎಲ್ ಎಂ ಎನ್ ಒ ಪಿ ಕ್ಯೂ ಆರ್ ಎಸ್ ಟಿ ಯು ವಿ ಡಬ್ಲ್ಯೂ ಎಕ್ಸ್ ವೈ ಝೆಡ್'.split(),
            'ए बी सी डी ई एफ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड'.split(),
        ),
    )
)
NTH = ' पहला दूसरा तीसरा चौथा पाँचवाँ छठा सातवाँ आठवाँ नौवाँ'.split(' ')


def word(w):
    if w.lower() in W:
        return W[w.lower()]
    if re.fullmatch(r'\d+[A-Z]?', w):
        return w, w
    m = re.fullmatch(r'(\d+)(st|nd|rd|th)', w)
    if m:
        n = int(m[1])
        return f'{n}ನೇ', NTH[n] if n < 10 else f'{n}वाँ'
    if re.fullmatch(r'([A-Z]\.?){1,7}', w):
        return tuple(''.join(LETTER[c][i] + '.' for c in w if c != '.') for i in (0, 1))


def by_words(name):
    name = re.sub(r'\b([A-Z])\.? (?=[A-Z]\b)', r'\1', name)   # M C Layout -> MC Layout
    l = [word(w) for w in name.split()]
    return tuple(' '.join(p[i] for p in l) for i in (0, 1)) if all(l) else None


# the sound of a name, roughly, to compare the two scripts
SOUND = {'k': 'ಕಖಗಘ', 'c': 'ಚಛಜಝ', 't': 'ಟಠಡಢತಥದಧ', 'n': 'ಙಞಣನಮಂ', 'p': 'ಪಫಬಭ', 'r': 'ರ', 'l': 'ಲಳ', 'v': 'ವ', 's': 'ಶಷಸ'}
KN = {c: k for k, v in SOUND.items() for c in v}
LAT = [('sh', 's'), ('ch', 'c'), ('z', 'c'), ('j', 'c'), ('q', 'k'), ('g', 'k'), ('d', 't'), ('m', 'n'), ('b', 'p'), ('f', 'p'), ('w', 'v'), ('x', 'ks')]


def sound(s):
    if re.search('[ಀ-೿]', s):
        r = ''.join(KN.get(c, '') for c in s)
    else:
        r = s.lower()
        for a, b in LAT:
            r = r.replace(a, b)
        r = re.sub('[^kctnprlvs]', '', r)
    return re.sub(r'(.)\1+', r'\1', r)


def far(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1):
            q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1] / max(len(a), len(b), 1)


SHORT = {'ॆ': 'े', 'ॊ': 'ो', 'ऎ': 'ए', 'ऒ': 'ओ'}   # short e and o, which Hindi does not have


def deva(kn, en):   # the two scripts are laid out alike: the same letter, 0x380 lower
    s = ''.join(chr(ord(c) - 0x380) if 0xC80 <= ord(c) <= 0xCFF else c for c in kn)
    s = s.translate(str.maketrans({**SHORT, 'ळ': 'ल', '\u200c': None, '\u200d': None}))
    a, b = s.split(), en.split()
    for i, w in enumerate(a):
        e = b[i].lower() if len(a) == len(b) else (b[-1].lower() if i == len(a) - 1 else '')
        if w.endswith('ि'):
            w = w[:-1] + 'ी'   # Hindi writes a long i at the end
        elif w.endswith('्') or (w.endswith('ु') and e and e[-1] != 'u'):
            w = w[:-1]   # Hindi writes no silent end: Kaval, Jakkur
        elif w.endswith('ं'):
            w = w[:-1] + 'म'
        elif re.search('[क-ह]$', w) and e.endswith('a') and not re.search('(नगर|अग्रहार|ग्रहार)$', w):
            w += 'ा'
        a[i] = w
    return ' '.join(a)


tidy = lambda s: re.sub(r'[\s.,;]+$', '', re.sub('[\u200b\u00ad]', '', s or '')).strip()
odd = []
for r in rows:
    if r[6] != 'area':
        continue
    r[0] = tidy(r[0]).replace('\u200c', '')
    made = by_words(r[0])
    if made:
        r[1], r[2] = made
        continue
    r[1], r[2] = tidy(r[1]), tidy(r[2]).translate(str.maketrans(SHORT))
    if r[1] and far(sound(r[1]), sound(r[0])) > 0.34:
        odd.append(f'{r[0]} = {r[1]}')
        r[1] = ''
    if r[1] and not r[2]:
        r[2] = deva(r[1], r[0])
json.dump(rows, open(out + '/names.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'names,', sum(1 for r in rows if r[1]), 'in Kannada,', sum(1 for r in rows if r[2]), 'in Hindi')
print('left out, does not sound like the English name:', ' | '.join(odd))
