/*
 * Keyword Animation Launcher
 * Ключевые слова добавляются в объект TRIGGERS ниже.
 * Файлы анимаций должны быть JavaScript (.js), потому что сайт работает в браузере.
 * Контракт файла анимации: вызвать window.registerSiteAnimation("id", (root) => { ...; return cleanup; });
 */
(() => {
  "use strict";

  // === ДОБАВЛЯЙ КЛЮЧЕВЫЕ СЛОВА ЗДЕСЬ ===
  // Формат: "слово или фраза": { id: "имя", src: "animations/файл.js" }
  // Несколько слов могут вести к одному файлу.
  const TRIGGERS = {
    "космос": { id: "blackhole", src: "animations/blackhole.js" },
    "черная дыра": { id: "blackhole", src: "animations/blackhole.js" },
    "чёрная дыра": { id: "blackhole", src: "animations/blackhole.js" },
    "чернаядыра": { id: "blackhole", src: "animations/blackhole.js" },
    "чёрнаядыра": { id: "blackhole", src: "animations/blackhole.js" },
    "череп": { id: "skull_roses", src: "animations/skull_roses.js" },
    "розы": { id: "skull_roses", src: "animations/skull_roses.js" },
    "череп с розами": { id: "skull_roses", src: "animations/skull_roses.js" },
    "солнце": { id: "sun_year", src: "animations/sun_year.js" },
    "звезда": { id: "sun_year", src: "animations/sun_year.js" },
    "кометы": { id: "comet_rain", src: "animations/comet_rain.js" },
    "комета": { id: "comet_rain", src: "animations/comet_rain.js" },
    "кометный дождь": { id: "comet_rain", src: "animations/comet_rain.js" }
  };
  // === КОНЕЦ СПИСКА КЛЮЧЕВЫХ СЛОВ ===

  const loaded = new Map();
  let overlay, stage, activeCleanup = null;

  const normalize = value => String(value || "")
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();

  function findTrigger(text) {
    const source = normalize(text);
    if (!source) return null;
    for (const [rawKeyword, config] of Object.entries(TRIGGERS)) {
      const keyword = normalize(rawKeyword);
      if (!keyword) continue;
      // Ищем отдельное слово/фразу, а не случайную часть другого слова.
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "u");
      if (pattern.test(source)) return config;
    }
    return null;
  }

  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement("section");
    overlay.id = "keyword-animation";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Анимация");
    overlay.innerHTML = '<button class="ka-close" type="button" aria-label="Закрыть анимацию">×</button><div class="ka-stage"></div>';
    document.body.append(overlay);
    stage = overlay.querySelector(".ka-stage");
    overlay.querySelector(".ka-close").addEventListener("click", close);
    overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
  }

  function close() {
  if (typeof activeCleanup === "function") {
    activeCleanup();
    activeCleanup = null;
  }

  const overlay = document.getElementById("keyword-animation");
  if (overlay) {
    overlay.classList.remove("on");
  }

  document.documentElement.classList.remove("ka-open");
  document.body.classList.remove("ka-open");

  const stage = overlay?.querySelector(".ka-stage");
  if (stage) stage.innerHTML = "";
}

  function loadAnimation(config) {
    if (typeof window.SiteAnimations?.[config.id] === "function") return Promise.resolve();
    if (loaded.has(config.src)) return loaded.get(config.src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = config.src;
      script.async = true;
      script.onload = () => {
        if (typeof window.SiteAnimations?.[config.id] === "function") resolve();
        else reject(new Error(`Файл ${config.src} загрузился, но не зарегистрировал анимацию "${config.id}".`));
      };
      script.onerror = () => reject(new Error(`Не удалось загрузить ${config.src}. Проверь путь и наличие файла.`));
      document.head.append(script);
    });
    loaded.set(config.src, promise);
    promise.catch(() => loaded.delete(config.src));
    return promise;
  }

  window.SiteAnimations = window.SiteAnimations || {};
  window.registerSiteAnimation = (id, render) => {
    if (typeof id !== "string" || typeof render !== "function") return;
    window.SiteAnimations[id] = render;
  };

  window.runKeywordAnimation = (text, source = "unknown") => {
    const config = findTrigger(text);
    if (!config) return false;
    ensureOverlay();
    close();
    overlay.classList.add("on");
    document.documentElement.classList.add("ka-open");
    document.body.classList.add("ka-open");
    stage.textContent = "Загрузка анимации…";
    (async () => {
      try {
        await loadAnimation(config);
        stage.replaceChildren();
        const cleanup = window.SiteAnimations[config.id](stage, { source, keywordText: String(text || "") });
        activeCleanup = typeof cleanup === "function" ? cleanup : null;
      } catch (error) {
        console.error("[анимация]", error);
        stage.textContent = "Эта анимация пока не добавлена. Проверь файл: " + config.src;
      }
    })();
    return true;
  };

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && overlay?.classList.contains("on")) close();
  });
})();
