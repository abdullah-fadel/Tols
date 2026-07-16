import json
import re

TASHKEEL_RE = re.compile(r'[ً-ْٰـ]')


def clean(word):
    return TASHKEEL_RE.sub('', word)


with open("synonyms.json", encoding="utf-8") as f:
    data = json.load(f)

out = {}
for nw, posmap in data.items():
    if len(nw) < 2:
        continue
    seen = set()
    merged = []
    for pos, words in posmap.items():
        for w in words:
            cw = clean(w)
            if cw and cw != nw and cw not in seen:
                seen.add(cw)
                merged.append(cw)
    merged.sort()
    if merged:
        out[nw] = merged

print("final words:", len(out))
with open("synonyms_final.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

import os
print("size:", os.path.getsize("synonyms_final.json"))
