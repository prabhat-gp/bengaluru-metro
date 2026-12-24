"""Kannada and Hindi names of areas -> names.json.

python tools/build_names.py OUT      after build_map.py. Running it again changes nothing

Names made of known words are put together from data/words_kn_hi.txt: Jayanagar 4th Block, HMT Layout.
Other names keep the Kannada of the open map if it sounds like the English name, and Hindi is written after that.
The rest stays in English.
"""

import re

from common import DATA, folders, read_json, write_json

KANNADA_LETTERS = 'ಎ ಬಿ ಸಿ ಡಿ ಇ ಎಫ್ ಜಿ ಎಚ್ ಐ ಜೆ ಕೆ ಎಲ್ ಎಂ ಎನ್ ಒ ಪಿ ಕ್ಯೂ ಆರ್ ಎಸ್ ಟಿ ಯು ವಿ ಡಬ್ಲ್ಯೂ ಎಕ್ಸ್ ವೈ ಝೆಡ್'.split()
HINDI_LETTERS = 'ए बी सी डी ई एफ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड'.split()
LETTERS = dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ', zip(KANNADA_LETTERS, HINDI_LETTERS, strict=True), strict=True))
HINDI_ORDINALS = ['', 'पहला', 'दूसरा', 'तीसरा', 'चौथा', 'पाँचवाँ', 'छठा', 'सातवाँ', 'आठवाँ', 'नौवाँ']

# Letters that sound alike share a sign, so that names in two scripts can be compared
SOUNDS = {
    'k': 'ಕಖಗಘ',
    'c': 'ಚಛಜಝ',
    't': 'ಟಠಡಢತಥದಧ',
    'n': 'ಙಞಣನಮಂ',
    'p': 'ಪಫಬಭ',
    'r': 'ರ',
    'l': 'ಲಳ',
    'v': 'ವ',
    's': 'ಶಷಸ',
}
SOUND_OF_KANNADA = {letter: sound for sound, letters in SOUNDS.items() for letter in letters}
SOUND_OF_LATIN = {
    'sh': 's',
    'ch': 'c',
    'z': 'c',
    'j': 'c',
    'q': 'k',
    'g': 'k',
    'd': 't',
    'm': 'n',
    'b': 'p',
    'f': 'p',
    'w': 'v',
    'x': 'ks',
}
MOST_DIFFERENT = 0.34

SHORT_VOWELS = {'ॆ': 'े', 'ॊ': 'ो', 'ऎ': 'ए', 'ऒ': 'ओ'}  # Hindi does not have them
KANNADA_TO_HINDI = 0x380  # both scripts are laid out alike in Unicode


def read_words():
    lines = (DATA / 'words_kn_hi.txt').read_text(encoding='utf-8').splitlines()
    rows = [line.split('|') for line in lines if line.strip() and line[0] != '#']
    return {english: (kannada, hindi) for english, kannada, hindi in rows}


def translate_word(word, words):
    if word.lower() in words:
        return words[word.lower()]
    if re.fullmatch(r'\d+[A-Z]?', word):
        return word, word
    if ordinal := re.fullmatch(r'(\d+)(st|nd|rd|th)', word):
        number = int(ordinal[1])
        return f'{number}ನೇ', HINDI_ORDINALS[number] if number < 10 else f'{number}वाँ'
    if re.fullmatch(r'([A-Z]\.?){1,7}', word):
        letters = [LETTERS[c] for c in word if c != '.']
        return tuple(''.join(f'{letter}.' for letter in script) for script in zip(*letters, strict=True))
    return None


def translate(name, words):
    """Kannada and Hindi, if every word is known."""
    name = re.sub(r'\b([A-Z])\.? (?=[A-Z]\b)', r'\1', name)  # M C Layout -> MC Layout
    translated = [translate_word(word, words) for word in name.split()]
    if all(translated):
        return [' '.join(script) for script in zip(*translated, strict=True)]
    return None


def sound_of(name):
    if re.search('[ಀ-೿]', name):
        sound = ''.join(SOUND_OF_KANNADA.get(c, '') for c in name)
    else:
        sound = name.lower()
        for letters, same in SOUND_OF_LATIN.items():
            sound = sound.replace(letters, same)
        sound = re.sub('[^kctnprlvs]', '', sound)
    return re.sub(r'(.)\1+', r'\1', sound)


def difference(a, b):
    """The share of letters to change to get from a to b."""
    costs = list(range(len(b) + 1))
    for i, letter in enumerate(a, 1):
        row = [i]
        for j, other in enumerate(b, 1):
            row.append(min(costs[j] + 1, row[-1] + 1, costs[j - 1] + (letter != other)))
        costs = row
    return costs[-1] / max(len(a), len(b), 1)


def hindi_ending(word, english):
    if word.endswith('ि'):
        return word[:-1] + 'ी'
    if word.endswith('्') or (word.endswith('ु') and english and english[-1] != 'u'):
        return word[:-1]
    if word.endswith('ं'):
        return word[:-1] + 'म'
    if re.search('[क-ह]$', word) and english.endswith('a') and not re.search('(नगर|अग्रहार|ग्रहार)$', word):
        return word + 'ा'
    return word


def to_hindi(kannada, english):
    hindi = ''.join(chr(ord(c) - KANNADA_TO_HINDI) if 'ಀ' <= c <= '\u0cff' else c for c in kannada)
    hindi = hindi.translate(str.maketrans({**SHORT_VOWELS, 'ळ': 'ल', '\u200c': None, '\u200d': None}))
    words, english = hindi.split(), english.lower().split()
    if len(words) != len(english):
        english = [''] * (len(words) - 1) + english[-1:]
    return ' '.join(map(hindi_ending, words, english))


def tidy(name):
    name = re.sub('[\u200b\u00ad]', '', name or '')
    return re.sub(r'[\s.,;]+$', '', name).strip()


def main():
    [out] = folders(__doc__, 1)
    rows, words = read_json(out / 'names.json'), read_words()
    left_out = []
    for row in rows:
        if row[6] != 'area':
            continue
        name = tidy(row[0]).replace('\u200c', '')
        kannada, hindi = tidy(row[1]), tidy(row[2]).translate(str.maketrans(SHORT_VOWELS))
        if translated := translate(name, words):
            kannada, hindi = translated
        else:
            if kannada and difference(sound_of(kannada), sound_of(name)) > MOST_DIFFERENT:
                left_out.append(f'{name} = {kannada}')
                kannada = ''
            if kannada and not hindi:
                hindi = to_hindi(kannada, name)
        row[:3] = name, kannada, hindi
    write_json(out / 'names.json', rows)
    print(
        len(rows),
        'names,',
        sum(bool(row[1]) for row in rows),
        'in Kannada,',
        sum(bool(row[2]) for row in rows),
        'in Hindi',
    )
    print('left out, sounds different:', ' | '.join(left_out))


if __name__ == '__main__':
    main()
