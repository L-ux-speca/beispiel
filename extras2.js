try {
// Спиритическая доска (секретное слово планшеткой)
(() => {
  const $ = s => document.querySelector(s);
  const mk = (id, h) => { const e = document.createElement("div"); e.id = id; e.innerHTML = h; document.body.append(e); return e; };
  const row = $("#write .row"), add = (t, f) => { const b = document.createElement("button"); b.className = "btn"; b.textContent = t; b.onclick = f; row.append(b); };

  const board = mk("board", '<div class="bd"><button class="x">×</button><h2>Спиритическая доска</h2><p>Выбери буквы, составь слово и нажми «проверить».</p><div class="lt"></div><div id="spell" aria-live="polite"></div><p id="boardMsg" aria-live="polite"></p><button class="btn" id="checkWord">проверить</button> <button class="btn" id="clr">стереть</button><i id="plan"></i></div>');
  const bd = board.querySelector(".bd"), lt = board.querySelector(".lt"), plan = board.querySelector("#plan"), sp = board.querySelector("#spell");
  let word = "";
  const normalize = value => String(value || "").trim().toLocaleUpperCase("ru-RU").replace(/Ё/g, "Е");
  const put = (x, y) => { const p = bd.getBoundingClientRect(); plan.style.transform = `translate(${x - p.left - 45}px,${y - p.top - 55}px)`; };
  const status = message => { board.querySelector("#boardMsg").textContent = message; };
  const shut = () => { board.classList.remove("on"); word = ""; sp.textContent = ""; status(""); };
  "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ".split("").forEach(ch => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = ch;
    b.onclick = () => {
      const a = b.getBoundingClientRect();
      put(a.left + a.width / 2, a.top + a.height / 2);
      word += ch; sp.textContent = word; status("");
    };
    lt.append(b);
  });
  bd.addEventListener("pointermove", e => put(e.clientX, e.clientY));
  function checkWord() {
    const answer = normalize(word);
    // На доске анимация запускается после нажатия «проверить».
    if (window.runKeywordAnimation && window.runKeywordAnimation(answer, "board")) {
      shut();
      return;
    }
    const main = normalize(C.secretWord);
    const secrets = C.secrets || {};
    const secretKey = Object.keys(secrets).find(k => normalize(k) === answer);
    if (main && answer === main) {
      shut(); unlocked = true; set("unlocked", true); $("#b3").hidden = false; setTimeout(() => go(3), 500); return;
    }
    if (secretKey) {
      const secret = secrets[secretKey];
      shut();
      setTimeout(() => openModal(secret.title, secret.text), 300); return;
    }
    bd.classList.remove("no");
    void bd.offsetWidth;
    bd.classList.add("no");
    status("Пока не совпало. Проверь слово или нажми «стереть», чтобы начать заново.");
  }
  board.querySelector("#checkWord").onclick = checkWord;
  board.querySelector(".x").onclick = shut;
  board.querySelector("#clr").onclick = () => { word = ""; sp.textContent = ""; status(""); };
  add("спиритическая доска", () => { board.classList.add("on"); });

  addEventListener("keydown", e => { if (e.key === "Escape") shut(); });
})();

} catch (e) { console.error("[extras2.js]", e); }
