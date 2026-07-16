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
  var appNoteEl = document.getElementById("app-note");

  var settingsToggle = document.getElementById("settings-toggle");
  var settingsPanel = document.getElementById("settings-panel");
  var modeBadge = document.getElementById("mode-badge");
  var apiKeyInput = document.getElementById("api-key-input");
  var saveKeyBtn = document.getElementById("save-key-btn");
  var clearKeyBtn = document.getElementById("clear-key-btn");

  var API_KEY_STORAGE_KEY = "textEnhancer.anthropicApiKey";
  // يمكن استبدال هذا بنموذج أرخص مثل claude-sonnet-5 إذا أردت خفض التكلفة.
  var AI_MODEL = "claude-opus-4-8";

  // ---------------------------------------------------------------------
  // الوضع المحلي (بدون اتصال): استبدال كلمات بمرادفاتها من قاموس عربي
  // ---------------------------------------------------------------------

  var DICTIONARY = typeof SYNONYMS !== "undefined" ? SYNONYMS : {};

  var TASHKEEL_RE = /[ً-ٰٟـ]/g;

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

  function dictionaryRephrase(text, intensity) {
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

  // ---------------------------------------------------------------------
  // الوضع الذكي: استدعاء Claude API لإعادة صياغة تفهم النص وتحافظ على معناه
  // ---------------------------------------------------------------------

  function getApiKey() {
    return (localStorage.getItem(API_KEY_STORAGE_KEY) || "").trim();
  }

  function intensityInstruction(intensity) {
    if (intensity <= 35) {
      return "غيّر أقل قدر ممكن من الكلمات والعبارات — فقط ما يحسّن الوضوح أو الصياغة بشكل طفيف جدًا.";
    }
    if (intensity <= 65) {
      return "أعد صياغة عدد معتدل من العبارات لتحسين الأسلوب، مع إبقاء أغلب الجمل قريبة من صياغتها الأصلية.";
    }
    return "أعد صياغة أكبر قدر ممكن من الجمل بأسلوب مختلف عن الأصل، دون المساس بالمعنى إطلاقًا.";
  }

  var SYSTEM_PROMPT = [
    "أنت مساعد متخصص في تحسين النصوص العربية.",
    "مهمتك إعادة صياغة النص الذي يرسله المستخدم مع الالتزام الصارم بما يلي:",
    "1. حافظ على المعنى الأصلي للنص بالكامل: لا تُغيّر الأفكار أو المعلومات أو الحقائق أو النبرة العامة.",
    "2. اجعل التعديلات طفيفة وآمنة: تحسين اختيار الكلمات وإصلاح الركاكة وتحسين تدفق الجمل، دون حذف أو إضافة معلومات جديدة.",
    "3. حافظ على نفس تقسيم الفقرات وبنية النص الأصلي قدر الإمكان.",
    "4. أعد فقط النص المُعاد صياغته كاملاً، دون أي مقدمات أو تعليقات أو عناوين أو علامات اقتباس أو رموز تنسيق."
  ].join("\n");

  function stripWrapping(text) {
    var trimmed = text.trim();
    var pairs = [['"""', '"""'], ["```", "```"], ['"', '"'], ["'", "'"], ["«", "»"]];
    for (var i = 0; i < pairs.length; i++) {
      var open = pairs[i][0];
      var close = pairs[i][1];
      if (trimmed.indexOf(open) === 0 && trimmed.lastIndexOf(close) === trimmed.length - close.length) {
        var inner = trimmed.slice(open.length, trimmed.length - close.length).trim();
        if (inner) return inner;
      }
    }
    return trimmed;
  }

  function aiRephrase(text, intensity) {
    var apiKey = getApiKey();
    var userContent = "درجة إعادة الصياغة المطلوبة: " + intensityInstruction(intensity) +
      "\n\nالنص المطلوب إعادة صياغته:\n" + text;

    return fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: 8000,
        output_config: { effort: "low" },
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userContent }]
      })
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) {
          if (response.status === 401) {
            throw new Error("مفتاح API غير صالح، تحقق منه في الإعدادات");
          }
          if (response.status === 429) {
            throw new Error("تم تجاوز الحد المسموح من الطلبات، حاول لاحقًا");
          }
          var message = (data && data.error && data.error.message) || ("HTTP " + response.status);
          throw new Error(message);
        }
        if (data.stop_reason === "refusal") {
          throw new Error("لم تتمكن الأداة من معالجة هذا النص.");
        }
        var textBlock = (data.content || []).filter(function (b) { return b.type === "text"; })[0];
        if (!textBlock || !textBlock.text) {
          throw new Error("لم يصل رد نصي من الأداة الذكية.");
        }
        return { text: stripWrapping(textBlock.text), changedCount: null };
      });
    });
  }

  // ---------------------------------------------------------------------
  // واجهة الإعدادات
  // ---------------------------------------------------------------------

  function updateModeBadge() {
    var hasKey = !!getApiKey();
    if (hasKey) {
      modeBadge.textContent = "الوضع الذكي (Claude) مفعّل";
      modeBadge.classList.add("mode-badge--ai");
      appNoteEl.textContent = "سيتم استخدام Claude لفهم النص وإعادة صياغته مع الحفاظ الكامل على معناه.";
    } else {
      modeBadge.textContent = "الوضع المحلي (بدون مفتاح API)";
      modeBadge.classList.remove("mode-badge--ai");
      appNoteEl.textContent = "بدون مفتاح API، تعتمد الأداة على استبدال الكلمات بمرادفاتها من قاموس عربي محلي، وقد لا تناسب كل الكلمات سياق الجملة دائمًا. أدخل مفتاح Anthropic API أعلاه للحصول على إعادة صياغة تفهم النص فعليًا وتحافظ على معناه.";
    }
  }

  settingsToggle.addEventListener("click", function () {
    var isHidden = settingsPanel.hasAttribute("hidden");
    if (isHidden) {
      settingsPanel.removeAttribute("hidden");
      settingsToggle.setAttribute("aria-expanded", "true");
      apiKeyInput.value = getApiKey();
    } else {
      settingsPanel.setAttribute("hidden", "");
      settingsToggle.setAttribute("aria-expanded", "false");
    }
  });

  saveKeyBtn.addEventListener("click", function () {
    var key = apiKeyInput.value.trim();
    if (key) {
      localStorage.setItem(API_KEY_STORAGE_KEY, key);
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
    updateModeBadge();
  });

  clearKeyBtn.addEventListener("click", function () {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
    apiKeyInput.value = "";
    updateModeBadge();
  });

  // ---------------------------------------------------------------------
  // منطق التشغيل الرئيسي
  // ---------------------------------------------------------------------

  function updateIntensityLabel() {
    intensityValue.textContent = intensityRange.value + "%";
  }

  function setBusy(isBusy) {
    rephraseBtn.disabled = isBusy;
    regenerateBtn.disabled = isBusy || !outputEl.value;
    rephraseBtn.textContent = isBusy ? "جارٍ إعادة الصياغة..." : "إعادة صياغة النص";
  }

  function runRephrase() {
    var text = inputEl.value.trim();
    if (!text) {
      inputEl.focus();
      return;
    }
    var intensity = parseInt(intensityRange.value, 10);
    var hasKey = !!getApiKey();

    setBusy(true);
    changedCountEl.textContent = hasKey ? "جارٍ التحليل عبر الذكاء الاصطناعي..." : "";

    var task = hasKey
      ? aiRephrase(text, intensity)
      : Promise.resolve(dictionaryRephrase(text, intensity));

    task.then(function (outcome) {
      outputEl.value = outcome.text;
      changedCountEl.textContent = outcome.changedCount === null
        ? "تمت إعادة الصياغة بواسطة Claude"
        : (outcome.changedCount > 0
          ? "تم تغيير " + outcome.changedCount + " كلمة"
          : "لم يتم العثور على مرادفات مناسبة لهذا النص");
      copyBtn.disabled = false;
      copyBtn.classList.remove("copied");
      copyBtn.textContent = "نسخ النص";
    }).catch(function (err) {
      if (hasKey) {
        changedCountEl.textContent = "تعذّر الاتصال بالذكاء الاصطناعي (" + err.message + ") — جرّب الوضع المحلي بمسح المفتاح.";
      } else {
        changedCountEl.textContent = "حدث خطأ أثناء إعادة الصياغة.";
      }
    }).finally(function () {
      setBusy(false);
    });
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
  updateModeBadge();
})();
