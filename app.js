window.addEventListener("error", (event) => {
  console.error(
    "Ошибка JavaScript:",
    event.message,
    "Файл:", event.filename,
    "Строка:", event.lineno
  );
});

window.addEventListener("unhandledrejection", (event) => {
  console.error("Ошибка асинхронной операции:", event.reason);
});

const $ = s => document.querySelector(s);
const NAMES = ["Алтарь", "Зелья", "Записка", "Для тебя"];
let C, F, cur = 0;
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let unlocked = get("unlocked", false);
function setTheme(k) {
  const aliases = { moon: "blue", gold: "mono" };
  const theme = setVisualTheme(aliases[k] || k);
  set("theme2", theme);
  document.querySelectorAll("#themes .btn").forEach(b => b.classList.toggle("cur", b.dataset.k === theme));
}
const base = n => n.replace(/\.[^.]+$/, "");
const url = (dir, n) => dir + "/" + encodeURIComponent(n);
const shuffled = items => {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

// ---- «История»: упорядоченный список фото, к каждому привязана своя записка (data/story.txt, data/story-mine.txt)
// Формат файла (блоки разделяются строкой, начинающейся с «## »; всё до первого «##» игнорируется):
//   ## имя_файла.jpg | подпись под фото (необязательно)
//   @seal                  печать, которую нужно сломать кликом (необязательно)
//   @until 2027-01-01      записка скрыта до даты (необязательно)
//   Заголовок записки
//   Текст записки, можно в несколько строк.
function parseStory(src) {
  const out = []; let cur = null;
  for (const raw of String(src || "").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const h = raw.match(/^##\s+(.+?)\s*(?:\|\s*(.*))?$/);
    if (h) { cur = { photo: h[1].trim(), caption: (h[2] || "").trim(), lines: [], seal: false, until: "" }; out.push(cur); continue; }
    if (!cur) continue;
    const d = raw.match(/^@(seal|until)\b\s*(.*)$/i);
    if (d) { if (d[1].toLowerCase() === "seal") cur.seal = true; else cur.until = d[2].trim(); continue; }
    cur.lines.push(raw);
  }
  return out.map(e => { const L = e.lines.join("\n").trim().split("\n"); const title = (L.shift() || "").trim(); return { photo: e.photo, caption: e.caption, title, text: L.join("\n").trim(), seal: e.seal, until: e.until }; });
}
// Привязывает записки и подписи к фото с учётом папки галереи.
function applyStory(entries, files, gallery) {
  const have = new Set(files);
  const order = [];

  C.notes = C.notes || {};
  C.captions = C.captions || {};

  entries.forEach(e => {
    if (!have.has(e.photo)) {
      console.warn("[история] файла нет в папке:", gallery, e.photo);
      return;
    }

    if (order.includes(e.photo)) {
      console.warn("[история] фото указано дважды:", gallery, e.photo);
      return;
    }

    order.push(e.photo);

    // У каждой галереи собственный ключ.
    const key = gallery + "::" + e.photo;

    if (e.caption) {
      C.captions[key] = e.caption;
    }

    if (e.title || e.text) {
      C.notes[key] = [{
        title: e.title,
        text: e.text,
        seal: e.seal || undefined,
        until: e.until || undefined
      }];
    } else {
      delete C.notes[key];
    }
  });

  const rest = files.filter(f => !order.includes(f));

  if (rest.length) {
    console.info(
      "[история] фото без отдельной записки:",
      gallery,
      rest.length
    );
  }

  return order;
}
const loadJSON = async (path, optional = false) => {
  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    if (optional) {
      console.warn(`[загрузка] ${path}: ${error.message}; использую пустые настройки.`);
      return {};
    }
    throw new Error(`${path}: ${error.message}`);
  }
};
const optText = async path => {
  try {
    const response = await fetch(path);
    if (!response.ok) {
      if (response.status !== 404) console.warn(`[загрузка] ${path}: HTTP ${response.status}`);
      return "";
    }
    return await response.text();
  } catch (error) {
    console.warn(`[загрузка] ${path}: ${error.message}`);
    return "";
  }
};
let STORY = { photos: [], mine: [] };

Promise.all([
  loadJSON("data/content.json"),
  loadJSON("data/files.json"),
  loadJSON("data/extras.json", true),
  optText("data/story.txt"),
  optText("data/story-mine.txt")
]).then(([c, f, e, s, sm]) => {
  if (!f || !Array.isArray(f.photos) || !Array.isArray(f.music)) {
    throw new Error("data/files.json: ожидаются массивы photos и music. Запусти update-lists.ps1.");
  }
  C = { ...e, ...c, ...(window.GIFT_CONFIG || {}) };
  C.notifyUrl = String(C.notifyUrl || "").replace(/\/+$/, "");
  F = f;
  STORY = { photos: parseStory(s), mine: parseStory(sm) };
  init();
}).catch(error => {
  console.error("[загрузка сайта]", error);
  const title = $("#sTitle");
  const message = $("#splash p");
  if (title) title.textContent = "Не удалось загрузить сайт";
  if (message) message.textContent = error.message || "Проверь файлы проекта и консоль браузера.";
});

const cands = n => Array.from({ length: n }, () => `<b class="cd" style="--h:${40 + Math.random() * 90 | 0}px;--w:${12 + Math.random() * 9 | 0}px;--d:-${(Math.random() * 3).toFixed(1)}s"><i></i><s></s></b>`).join("");
const TPL = () => '<aside class="notes"><div class="nb"><h3>Записки</h3><div class="pg"></div></div></aside><div class="altar"><div class="stage"><svg class="sigil s1" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/><circle cx="50" cy="50" r="43"/><polygon points="50,90 26.5,17.6 88,62.4 12,62.4 73.5,17.6"/></svg><svg class="sigil s2" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/><circle cx="50" cy="50" r="43"/><path d="M58,22 A30,30 0 1 0 58,78 A40,40 0 0 1 58,22Z"/><circle cx="74" cy="30" r="1.5"/><circle cx="80" cy="52" r="1"/><circle cx="70" cy="72" r="1.5"/></svg><svg class="sigil s3" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/><circle cx="50" cy="50" r="43"/><rect x="22" y="22" width="56" height="56"/><rect x="22" y="22" width="56" height="56" transform="rotate(45 50 50)"/><circle cx="50" cy="50" r="14"/></svg><svg class="sigil s4" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><path d="M50 5 L61 34 L92 25 L72 50 L92 75 L61 66 L50 95 L39 66 L8 75 L28 50 L8 25 L39 34 Z"/><circle cx="50" cy="50" r="18"/><path d="M50 25 V75 M25 50 H75"/></svg><div class="cands">' + cands(4) + '</div><div class="fw"><div class="frame"><img class="photo" alt=""></div></div><div class="cands">' + cands(4) + '</div></div><div class="table"></div><p class="cap"></p><div class="seqnav"><button class="prev btn" hidden>‹ назад</button><span class="count"></span><button class="next btn">следующее фото</button></div><button class="flt btn">вид: обычный</button></div><aside class="pslot"></aside>';

function makeAltar(root, dir, files, seq, key) {
  root.innerHTML = TPL();
  const img = root.querySelector(".photo"), cap = root.querySelector(".cap"), box = root.querySelector(".pg");
  const prev = root.querySelector(".prev"), next = root.querySelector(".next"), count = root.querySelector(".count");
  // При seq=false фото показываются в случайной последовательности без повторов до нового цикла.
  let idx = seq ? Math.min(Math.max(+get("pos_" + key, 0) || 0, 0), Math.max(files.length - 1, 0)) : -1;
  let randomOrder = shuffled(files), randomPos = 0;
  let timer, renderTimer = null, renderVersion = 0;
  if (seq) { prev.hidden = false; next.textContent = "дальше ›"; }

function renderNotes(name) {
  box.innerHTML = "";

  const key = dir + "::" + name;
  const list = (C.notes || {})[key] || [];

  if (!list.length) {
    box.innerHTML = "<em>Здесь пока пусто</em>";
  }

  list.forEach(n => {
    const b = document.createElement("button");

    b.className = "note";
    b.innerHTML = "<b></b><span></span>";

    b.firstChild.textContent = n.title || "";
    b.lastChild.textContent = n.text || "";

    const left = n.until
      ? Math.ceil((new Date(n.until) - Date.now()) / 864e5)
      : 0;

    if (left > 0) {
      b.lastChild.textContent =
        "Запечатано. Откроется через " + left + " дн.";

      b.style.opacity = .7;
      b.classList.add("sealed", "fut");

      box.append(b);
      return;
    }

    const bk = get("broken", []);

    if (n.seal && !bk.includes(n.title)) {
      b.classList.add("sealed");
    }

    b.onclick = () => {
      if (b.classList.contains("sealed")) {
        b.classList.remove("sealed");
        set("broken", bk.concat(n.title));

        setTimeout(() => openModal(n.title, n.text), 450);
      } else {
        openModal(n.title, n.text);
      }
    };

    box.append(b);
  });
}
  function schedule() {  // autoMinutes: 0 = только вручную; по умолчанию случайные 3–5 минут
    clearTimeout(timer); const am = C.autoMinutes;
    if (am === 0 || (seq && am === undefined) || files.length < 2) return;
    timer = setTimeout(() => show(1), am > 0 ? am * 6e4 * (0.75 + Math.random() * 0.5) : (180 + Math.random() * 120) * 1000);
  }
  function show(step) {
    if (!files.length) { cap.textContent = "В папке " + dir + " пока нет фото"; return; }
    let name;
    if (seq) {
      if (step) idx = (idx + step + files.length) % files.length;
      set("pos_" + key, idx);
      count.textContent = (idx + 1) + " / " + files.length;
      name = files[idx];
    } else {
      if (randomPos >= randomOrder.length) {
        randomOrder = shuffled(files);
        if (randomOrder.length > 1 && randomOrder[0] === files[idx]) {
          [randomOrder[0], randomOrder[1]] = [randomOrder[1], randomOrder[0]];
        }
        randomPos = 0;
      }
      name = randomOrder[randomPos++];
      count.textContent = `${randomPos} / ${files.length}`;
      idx = files.indexOf(name);
    }
    const version = ++renderVersion;
    clearTimeout(renderTimer);
    img.classList.add("fade");
    renderTimer = setTimeout(() => {
      if (version !== renderVersion) return;
      img.onload = img.onerror = () => {
        if (version === renderVersion) img.classList.remove("fade");
      };
      img.src = url(dir, name);
      cap.textContent =
        (C.captions || {})[dir + "::" + name] || "";
      renderNotes(name);
    }, 600);
    schedule();
  }
  prev.onclick = () => show(-1); next.onclick = () => show(1);
  show(0);
}

function init() {
  $("#sTitle").textContent = C.title || "Для тебя";
  $("#hint").textContent = C.hint || "";
  NAMES.forEach((n, i) => {
    const b = document.createElement("button");
    b.textContent = n; b.id = "b" + i; b.onclick = () => go(i);
    $("#tabs").append(b);
  });
  $("#b3").hidden = !unlocked;

  const o0 = STORY.photos.length
  ? applyStory(STORY.photos, F.photos || [], "photos")
  : [];

const o3 = STORY.mine.length
  ? applyStory(STORY.mine, F.myPhotos || [], "my-photos")
  : [];
  // Записки и подписи привязаны к имени файла, поэтому случайный порядок не нарушает пары.
  makeAltar($("#t0"), "photos", F.photos || [], false, "photos");
  makeAltar($("#t3"), "my-photos", F.myPhotos || [], false, "my-photos");

  const pl = document.createElement("div");
  pl.id = "player";
  pl.innerHTML = '<h3>Её песня</h3><div class="deck"><div class="vinyl"><div class="lab"></div></div><div class="arm"></div></div><p id="song"></p><div class="seek-row"><input id="seek" type="range" min="0" max="100" value="0" step="0.1"><span id="tm">0:00 / 0:00</span></div><div class="ctl"><button id="pp" class="btn">играть</button><label class="vl">громкость<input id="vol" type="range" min="0" max="1" step="0.05" value="1"></label></div><audio id="audio" loop preload="none"></audio><label class="btn">загрузить свою<input id="file" type="file" accept="audio/*" hidden></label>';
  $("#t0 .pslot").append(pl);
  const audio = $("#audio");
  let uploadedAudioUrl = null;
  $("#song").textContent = (F.music || []).length ? "Перемешиваю плейлист…" : "Положи mp3 в папку music";
  const pp = $("#pp"), seek = $("#seek"), fmt = t => isFinite(t) ? Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0") : "0:00";
  pp.onclick = () => audio.paused ? audio.play() : audio.pause();
  audio.onplay = () => { pl.classList.add("on"); pp.textContent = "пауза"; };
  audio.onpause = () => { pl.classList.remove("on"); pp.textContent = "играть"; };
  audio.ontimeupdate = () => { seek.value = audio.duration ? audio.currentTime / audio.duration * 100 : 0; $("#tm").textContent = fmt(audio.currentTime) + " / " + fmt(audio.duration); };
  seek.oninput = () => { if (audio.duration) audio.currentTime = seek.value / 100 * audio.duration; };
  let volMul = 1;
  const applyVol = () => { audio.volume = (+$("#vol").value) * volMul; };
  $("#vol").oninput = applyVol; window.setVolMul = m => { volMul = m; applyVol(); };
  if (window.setupPlaylist) setupPlaylist();

  $("#file").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (uploadedAudioUrl) URL.revokeObjectURL(uploadedAudioUrl);
    uploadedAudioUrl = URL.createObjectURL(f);
    audio.src = uploadedAudioUrl;
    $("#song").textContent = f.name;
    notify(`Добавлен аудиофайл: ${f.name}\nРазмер: ${(f.size / 1024 / 1024).toFixed(2)} MiB`, "upload");
    audio.play().catch(err => console.warn("Не удалось запустить выбранный аудиофайл:", err));
  };
  addEventListener("pagehide", () => {
    if (uploadedAudioUrl) URL.revokeObjectURL(uploadedAudioUrl);
  }, { once: true });
  $("#splash").onclick = () => { $("#splash").classList.add("gone"); audio.play().catch(() => {}); };
  $("#save").onclick = saveNote;
  $("#dl").onclick = download;
  $("#close").onclick = closeModal;
  $("#modal").onclick = e => { if (e.target.id === "modal") closeModal(); };
  document.addEventListener("keydown", onKey);
  const th = document.createElement("div"); th.id = "themes";
  [["mono", "Чёрно-белая"], ["wine", "Бордовая"], ["blue", "Тёмно-синяя"], ["green", "Зелёная"]].forEach(([k, n]) => {
    const b = document.createElement("button");
    b.className = "btn"; b.textContent = n; b.dataset.k = k; b.title = n + " тема"; b.setAttribute("aria-label", n + " тема"); b.onclick = () => setTheme(k); th.append(b);
  });
  document.body.append(th); setTheme(get("theme2", "wine"));
  if (typeof window.initPotionsBook === "function") window.initPotionsBook();
  renderSaved(); go(0);
}

function visible() { return [0, 1, 2].concat(unlocked ? [3] : []); }

function go(n) {
  if (n === 3 && !unlocked) return;
  cur = n;
  document.body.dataset.tab = n;
  document.querySelectorAll(".tab").forEach((t, i) => t.classList.toggle("on", i === n));
  document.querySelectorAll("#tabs button").forEach((b, i) => b.classList.toggle("on", i === n));
  if (n === 0 || n === 3) $("#t" + n + " .pslot").append($("#player"));
}

function onKey(e) {
  if (e.key === "Escape") return closeModal();
  if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const v = visible(), i = v.indexOf(cur);
  if (e.key === "ArrowRight") go(v[(i + 1) % v.length]);
  if (e.key === "ArrowLeft") go(v[(i - 1 + v.length) % v.length]);
}

function openModal(title, text) {
  const m = $("#modal");
  m.querySelector("h2").textContent = title || "";
  m.querySelector("p").textContent = text || "";
  m.classList.add("on");
}
function closeModal() { $("#modal").classList.remove("on"); }


async function saveNote() {
  const text = $("#text").value.trim();
  if (!text) return;
  const all = get("notes", []);
  const date = new Date().toLocaleString("ru-RU");
  all.unshift({ text, date });
  set("notes", all);
  // Счётчик отправленных записок попадёт в следующий отчёт статистики.
  window.dispatchEvent(new Event("gift:note-saved"));
  const delivered = await notify(`Дата: ${date}\n\n${text}`, "note");
  // Проверяем текст записки на ключевые слова для запуска браузерных ASCII-анимаций.
  if (window.runKeywordAnimation) window.runKeywordAnimation(text, "notes");
  const deliveryMessage = delivered
    ? "Отправлено в Telegram."
    : "Не удалось подтвердить отправку в Telegram.";
  const hit = Object.keys(C.secrets || {}).find(k => text.toLowerCase().includes(k.toLowerCase()));
  if (hit) setTimeout(() => openModal(C.secrets[hit].title, C.secrets[hit].text), 700);
  $("#text").value = ""; renderSaved();
  const word = (C.secretWord || "").toLowerCase();
  if (word && text.toLowerCase().includes(word) && !unlocked) {
    unlocked = true; set("unlocked", true);
    $("#b3").hidden = false;
    $("#msg").textContent = `${C.unlockMessage || "Открылась ещё одна вкладка."} ${deliveryMessage}`;
    setTimeout(() => go(3), 2200);
  } else {
    $("#msg").textContent = `Записка сохранена. ${deliveryMessage}`;
  }
}

function renderSaved() {
  const box = $("#saved"); box.innerHTML = "";
  get("notes", []).forEach(n => {
    const d = document.createElement("div");
    d.className = "saved"; d.innerHTML = "<small></small><span></span>";
    d.firstChild.textContent = n.date; d.lastChild.textContent = n.text;
    box.append(d);
  });
}

function download() {
  const all = get("notes", []);
  if (!all.length) { $("#msg").textContent = "Пока нет записок."; return; }
  const txt = all.map(n => n.date + "\n" + n.text).join("\n\n---\n\n");
  const a = document.createElement("a");
  const blobUrl = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
  a.href = blobUrl;
  a.download = "записки.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

async function notify(text, kind) {
  if (!C.notifyUrl) {
    console.warn("[Telegram] Уведомление не отправлено: notifyUrl не задан.");
    return false;
  }
  try {
    // Worker требует Firebase ID token для записок и загруженных файлов.
    const idToken = await window.GIFT_AUTH?.getIdToken?.();
    if (!idToken) throw new Error("Нет подтверждённой Google-сессии.");
    const response = await fetch(C.notifyUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Key": C.notifyKey || "",
        "X-Firebase-Token": idToken
      },
      body: JSON.stringify({ text, kind })
    });
    const answer = await response.text();
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${answer}`);
    let result = {};
    try { result = JSON.parse(answer); } catch {}
    if (result.telegramSent === false) throw new Error("Worker не подтвердил отправку в Telegram.");
    return true;
  } catch (error) {
    console.error(`[Telegram] Не удалось отправить ${kind}:`, error);
    return false;
  }
}
