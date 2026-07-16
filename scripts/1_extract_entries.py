import xml.etree.ElementTree as ET
import json
import re
from collections import defaultdict

SRC = "awn4.xml"

# Pass 1: read LexicalEntry -> (id, writtenForm, pos)
# and Sense -> (lexentry_id, synset_id)
# We do this in one streaming pass using iterparse, tracking current LexicalEntry.

entry_word = {}   # entry_id -> writtenForm
entry_pos = {}    # entry_id -> pos
synset_entries = defaultdict(set)  # synset_id -> set(entry_id)

context = ET.iterparse(SRC, events=("start", "end"))
current_entry_id = None
current_word = None
current_pos = None

count_entries = 0
for event, elem in context:
    if event == "start":
        if elem.tag == "LexicalEntry":
            current_entry_id = elem.get("id")
        continue
    # end event
    if elem.tag == "Lemma":
        current_word = elem.get("writtenForm")
        current_pos = elem.get("partOfSpeech")
    elif elem.tag == "Sense":
        syn = elem.get("synset")
        if syn and current_entry_id:
            synset_entries[syn].add(current_entry_id)
    elif elem.tag == "LexicalEntry":
        if current_entry_id and current_word:
            entry_word[current_entry_id] = current_word
            entry_pos[current_entry_id] = current_pos
        count_entries += 1
        current_entry_id = None
        current_word = None
        current_pos = None
        elem.clear()

print("entries:", count_entries, "words:", len(entry_word), "synsets:", len(synset_entries))

with open("entry_word.json", "w", encoding="utf-8") as f:
    json.dump({"entry_word": entry_word, "entry_pos": entry_pos,
               "synset_entries": {k: list(v) for k, v in synset_entries.items()}},
              f, ensure_ascii=False)

print("wrote entry_word.json")
