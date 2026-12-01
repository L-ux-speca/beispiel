try {
// Статистика посещений. Содержание записки отправляется отдельно только после нажатия «сохранить».
(() => {
  const $ = s => document.querySelector(s), KEY = "stats2";
  const TABS = ["Алтарь", "Зелья", "Записка", "Для тебя"];
  const MIN_ACTIVE_SEC = 10; // меньше этого отчёт не отправляется
  let on = get("memOn", !(window.GIFT_CONFIG && GIFT_CONFIG.memoryDefault === false)), n = 0, sending = false;

  const blank = () => ({
    pv: {}, ps: {}, sp: {}, ss: {}, up: {},
    tabs: {}, notes: {}, btn: {},
    t0: Date.now()
  });

  const T = Object.assign(blank(), get(KEY, {}));
  // Старые версии статистики могли не содержать новые разделы.
  // Гарантируем наличие всех вложенных счётчиков перед первым инкрементом.
  for (const k of Object.keys(blank())) {
    if (!T[k] || typeof T[k] !== "object" || Array.isArray(T[k])) T[k] = {};
  }
  const S = blank();
  const inc = (k, name, v = 1) => {
    if (!on || !name) return;
    S[k][name] = (S[k][name] || 0) + v;
    T[k][name] = (T[k][name] || 0) + v;
  };

  const nameOf = el =>
    el && el.src
      ? decodeURIComponent(el.src.split("/").pop().split("?")[0])
      : "";

  let last = "";

  setInterval(() => {
    if (!on || document.hidden) return;

const spl = $("#splash");
if (spl && !spl.classList.contains("gone")) return;

    inc("tabs", TABS[cur]);

    const nm = nameOf(
      cur === 0 ? $("#t0 .photo") :
      cur === 3 ? $("#t3 .photo") : null
    );

    if (nm) {
      if (nm !== last) {
        inc("pv", nm);
        last = nm;
      }
      inc("ps", nm);
    }

    const a = $("#audio");
    if (a && !a.paused) {
      inc("ss", $("#song")?.textContent || "песня");
    }

    if (!(++n % 15)) set(KEY, T);
  }, 1000);

  document.addEventListener("play", e => {
    const t = e.target;

    if (t.id === "audio") {
      inc("sp", $("#song")?.textContent || "песня");
    }
  }, true);

  document.addEventListener("change", e => {
    if (e.target.id === "file" && e.target.files[0]) {
      inc("up", e.target.files[0].name);
    }
  }, true);

  // Считаем именно отправленные пользователем записки, а не только открытия модальных окон.
  window.addEventListener("gift:note-saved", () => {
    inc("notes", "Отправленные записки");
    // Если сессия уже набрала минимальное время, отправляем обновлённую статистику сразу.
    flush();
  });

  document.addEventListener("click", e => {
    const b = e.target.closest(".btn,#tabs button");

    if (b && b.id !== "mem" && b.textContent.trim()) {
      inc("btn", b.textContent.trim().slice(0, 30));
    }
  }, true);

  const om = window.openModal;

  if (typeof om === "function") {
    window.openModal = (t, x) => {
      inc("notes", t);
      om(t, x);
    };
  }

  const top = (o, k = 5) =>
    Object.entries(o)
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map(([a, b]) => a + " — " + b)
      .join("\n") || "—";

  const note = document.createElement("small");
  note.id = "memnote";
  note.textContent =
    "Сайт отправляет владельцу статистику посещений: открытые вкладки, фото, музыка, действия и названия выбранных файлов (сами файлы не загружаются). Тексты записок отправляются владельцу в Telegram после нажатия «сохранить», независимо от переключателя статистики. Сбор статистики можно отключить кнопкой в правом верхнем углу.";

  $("#splash")?.firstElementChild?.append(note);

  function status(message) {
    console.info("[gift-stats]", message);
  }

  async function flush() {
    const act = Object.values(S.tabs)
      .reduce((a, b) => a + b, 0);

    if (!on || act < MIN_ACTIVE_SEC || sending) return;

    if (
      typeof C === "undefined" ||
      !C ||
      !C.notifyUrl ||
      !C.notifyKey
    ) {
      status("Не отправлено: отсутствует notifyUrl или notifyKey.");
      return;
    }

    const text =
      `Сессия: ${Math.round((Date.now() - S.t0) / 60000)} мин\n\n` +
      `Вкладки, сек:\n${top(S.tabs, 4)}\n\n` +
      `Фото, просмотры:\n${top(S.pv)}\n` +
      `Фото, секунды:\n${top(S.ps, 3)}\n\n` +
      `Песни, сек:\n${top(S.ss, 4)}\n` +
      `Загружала:\n${top(S.up, 3)}\n\n` +
      `Записки открыты:\n${top(S.notes)}\n\n` +
      `Нажатия:\n${top(S.btn, 6)}\n\n` +
      `ЗА ВСЁ ВРЕМЯ\n` +
      `Фото, сек:\n${top(T.ps)}\n` +
      `Песни, сек:\n${top(T.ss)}`;

    const snap = JSON.parse(JSON.stringify(S));

    sending = true;
    status("Отправляю отчёт…");

    try {
      const idToken = await window.GIFT_AUTH?.getIdToken?.();
      if (!idToken) throw new Error("Пользователь не авторизован через Google.");

      const response = await fetch(C.notifyUrl, {
        method: "POST",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          "X-Key": C.notifyKey,
          "X-Firebase-Token": idToken
        },
        body: JSON.stringify({
          text,
          kind: "log",
          data: snap
        })
      });

      const answer = await response.text();

      if (!response.ok) {
        throw new Error(
          `Worker ответил HTTP ${response.status}: ${answer}`
        );
      }

      Object.assign(S, blank());
      set(KEY, T);

      status("Отчёт принят Worker (HTTP " + response.status + ").");

    } catch (err) {
      status("Ошибка отправки: " + (err?.message || err));

    } finally {
      sending = false;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
  });

  addEventListener("pagehide", flush);

  setInterval(flush, 180 * 1000);

  const mem = document.createElement("button");
  mem.id = "mem";
  mem.className = "btn";

  const lab = () => {
    mem.textContent = on
      ? "отключить статистику"
      : "включить статистику";
    mem.setAttribute("aria-pressed", String(on));
    mem.setAttribute("aria-label", on ? "Отключить сбор статистики" : "Включить сбор статистики");
  };

  mem.onclick = () => {
    if (on) flush();

    on = !on;
    set("memOn", on);
    lab();

    status(
      on ? "Память включена." : "Память выключена."
    );
  };

  lab();
  document.body.append(mem);
})();
} catch (e) { console.error("[track.js]", e); }
