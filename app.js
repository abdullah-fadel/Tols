(function () {
  "use strict";

  var inputEl = document.getElementById("input-text");
  var outputEl = document.getElementById("output-text");
  var rephraseBtn = document.getElementById("rephrase-btn");
  var regenerateBtn = document.getElementById("regenerate-btn");
  var copyBtn = document.getElementById("copy-btn");
  var intensityRange = document.getElementById("intensity-range");
  var intensityValue = document.getElementById("intensity-value");
  var changedCountEl = document.getElementById("changed-count");

  var DICTIONARY = typeof SYNONYMS !== "undefined" ? SYNONYMS : {};

  var TASHKEEL_RE = /[ً-ٰٟـ]/g;

  var PREFIXES = ["بال", "كال", "وال", "فال", "لل", "ال", "و", "ف", "ب", "ل", "ك"];

  // كلمات وظيفية (حروف جر، ضمائر، أدوات ربط، أفعال ناسخة...) يجب ألا تُستبدل أبداً،
  // لأن تطبيع الهمزات (أ/إ/آ -> ا) قد يجعلها مطابقة صدفةً لكلمات أخرى في القاموس
  // (مثال: "إلى" تتطابق بعد التطبيع مع "آلي").
  var STOPWORDS = new Set([
    "من", "في", "علي", "الي", "عن", "مع", "هذا", "هذه", "ذلك", "تلك",
    "التي", "الذي", "الذين", "اللاتي", "اللواتي", "ثم", "او", "لكن", "لكنها", "لكنه",
    "ان", "كان", "كانت", "كانوا", "يكون", "تكون", "اكون", "نكون",
    "لا", "لم", "لن", "ما", "هل", "كل", "بعض", "حتي", "اذا", "لو",
    "قد", "سوف", "س", "هو", "هي", "هم", "هن", "انت", "انتما", "انتم", "انتن",
    "انا", "نحن", "لك", "له", "لها", "لهم", "لهن", "لكما", "بين", "دون",
    "بعد", "قبل", "عند", "نحو", "حول", "ضد", "لدي", "عبر", "خلال", "حسب",
    "وفق", "غير", "سوي", "كيف", "متي", "اين", "لماذا", "ماذا", "الا", "بل",
    "ايضا", "نعم", "كلا", "ذا", "ذي", "اولئك", "هؤلاء", "كذلك", "لذلك",
    "فقط", "ربما", "ليس", "ليست", "يا", "ايها", "منذ", "حين", "عندما",
    "كما", "لما", "انما", "اذ", "لعل", "ليت", "هما"
  ]);

  function normalize(word) {
    return word
      .replace(TASHKEEL_RE, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه");
  }

  function lookup(normWord) {
    if (STOPWORDS.has(normWord)) return null;
    if (DICTIONARY[normWord]) {
      return { prefixLen: 0, list: DICTIONARY[normWord] };
    }
    for (var i = 0; i < PREFIXES.length; i++) {
      var p = PREFIXES[i];
      if (normWord.indexOf(p) === 0 && normWord.length - p.length >= 2) {
        var stem = normWord.slice(p.length);
        if (STOPWORDS.has(stem)) continue;
        if (DICTIONARY[stem]) {
          return { prefixLen: p.length, list: DICTIONARY[stem] };
        }
      }
    }
    return null;
  }

  function pickSynonym(list, originalNorm) {
    var candidates = list.filter(function (w) {
      return normalize(w) !== originalNorm;
    });
    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  var ARABIC_WORD_RE = /[؀-ۿ]+/;
  var SPLIT_RE = /([؀-ۿ]+)/;

  function rephrase(text, intensity) {
    var probability = intensity / 100;
    var changedCount = 0;

    var parts = text.split(SPLIT_RE);
    var result = parts.map(function (part) {
      if (!part || !ARABIC_WORD_RE.test(part)) {
        return part;
      }

      var normWord = normalize(part);
      var match = lookup(normWord);
      if (!match) return part;

      if (Math.random() > probability) return part;

      var stemNorm = match.prefixLen > 0 ? normWord.slice(match.prefixLen) : normWord;
      var synonym = pickSynonym(match.list, stemNorm);
      if (!synonym) return part;

      changedCount++;
      var prefixText = match.prefixLen > 0 ? part.slice(0, match.prefixLen) : "";
      return prefixText + synonym;
    });

    return { text: result.join(""), changedCount: changedCount };
  }

  function updateIntensityLabel() {
    intensityValue.textContent = intensityRange.value + "%";
  }

  function runRephrase() {
    var text = inputEl.value.trim();
    if (!text) {
      inputEl.focus();
      return;
    }
    var intensity = parseInt(intensityRange.value, 10);
    var outcome = rephrase(text, intensity);
    outputEl.value = outcome.text;
    changedCountEl.textContent = outcome.changedCount > 0
      ? "تم تغيير " + outcome.changedCount + " كلمة"
      : "لم يتم العثور على مرادفات مناسبة لهذا النص";
    copyBtn.disabled = false;
    regenerateBtn.disabled = false;
    copyBtn.classList.remove("copied");
    copyBtn.textContent = "نسخ النص";
  }

  rephraseBtn.addEventListener("click", runRephrase);
  regenerateBtn.addEventListener("click", runRephrase);
  intensityRange.addEventListener("input", updateIntensityLabel);

  copyBtn.addEventListener("click", function () {
    if (!outputEl.value) return;
    navigator.clipboard.writeText(outputEl.value).then(function () {
      copyBtn.textContent = "تم النسخ";
      copyBtn.classList.add("copied");
      setTimeout(function () {
        copyBtn.textContent = "نسخ النص";
        copyBtn.classList.remove("copied");
      }, 1500);
    });
  });

  updateIntensityLabel();
})();
