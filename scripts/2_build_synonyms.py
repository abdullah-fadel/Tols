import json
import re
from collections import defaultdict

with open("entry_word.json", encoding="utf-8") as f:
    data = json.load(f)

entry_word = data["entry_word"]
entry_pos = data["entry_pos"]
synset_entries = data["synset_entries"]

TASHKEEL = re.compile(r'[ؗ-ًؚ-ْٰـ]')

def normalize(w):
    w = TASHKEEL.sub('', w)
    w = w.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا')
    w = w.replace('ى', 'ي')
    w = w.replace('ة', 'ه')
    return w.strip()

# word (normalized) -> set of (display_form, pos) synonyms, grouped by pos to keep grammatical class consistent
syn_map = defaultdict(lambda: defaultdict(set))  # norm_word -> pos -> set(display forms)

single_word_re = re.compile(r'^[؀-ۿ]+$')  # only single-token Arabic words (no spaces/digits)

for syn_id, ids in synset_entries.items():
    words_by_pos = defaultdict(set)
    for eid in ids:
        w = entry_word.get(eid)
        pos = entry_pos.get(eid)
        if not w or not single_word_re.match(w):
            continue
        words_by_pos[pos].add(w)
    for pos, words in words_by_pos.items():
        if len(words) < 2:
            continue
        for w in words:
            nw = normalize(w)
            others = {o for o in words if o != w}
            syn_map[nw][pos] |= others

# Flatten: norm_word -> pos -> list, and also keep a "display" preference (most common surface form for the key itself not needed since we key by normalized form and store synonym surface forms)
out = {}
for nw, posmap in syn_map.items():
    if not nw:
        continue
    entry = {}
    for pos, words in posmap.items():
        lst = sorted(words)
        if lst:
            entry[pos] = lst
    if entry:
        out[nw] = entry

print("distinct normalized words with synonyms:", len(out))

with open("synonyms.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

import os
print("size bytes:", os.path.getsize("synonyms.json"))
