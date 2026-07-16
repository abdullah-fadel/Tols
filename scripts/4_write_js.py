import json

with open("synonyms_final.json", encoding="utf-8") as f:
    data = json.load(f)

with open("../data/synonyms.js", "w", encoding="utf-8") as f:
    f.write("const SYNONYMS = ")
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

print("wrote data/synonyms.js")
