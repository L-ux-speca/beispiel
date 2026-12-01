try {
// Ритуал зажигания свечей, засыпающий алтарь, ночной режим, фотопроявка, пишущая машинка
(() => {
  const $ = s => document.querySelector(s), splash = $("#splash");
  const cfg = k => (typeof C !== "undefined" && C) ? C[k] : undefined;

  // ----- 1. зажечь свечи при входе
  const wicks = document.createElement("div"); wicks.id = "wicks";
  wicks.innerHTML = Array.from({ length: 5 }, (_, i) => `<b class="cd" style="--h:${70 + (i * 37) % 50}px;--w:22px;--d:-${i * 0.6}s"><i></i></b>`).join("");
  splash.firstElementChild.insertBefore(wicks, splash.querySelector("p"));
  splash.querySelector("p").textContent = "зажги свечи, чтобы войти";
  let done = false;
  splash.addEventListener("click", e => {
    if (done || cfg("ritual") === false) return;
    // Одного клика по заставке достаточно — микрофон не нужен.
    e.stopImmediatePropagation();
    wicks.querySelectorAll(".cd").forEach(c => c.classList.add("lit"));
    done = true;
    splash.querySelector("p").textContent = "входи";
    setTimeout(() => splash.click(), 450);
  }, true);
  splash.setAttribute("role", "button");
  splash.setAttribute("tabindex", "0");
  splash.setAttribute("aria-label", "Нажми, чтобы войти");
  splash.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      splash.click();
    }
  });

  // ----- 2. засыпающий алтарь (по умолчанию 8 минут, sleepMinutes в extras.json) и ночной режим
  let idle, lvl = 1, tgt = 1, ft;
  const fade = t => {
    tgt = t; clearInterval(ft);
    ft = setInterval(() => {
      lvl += (tgt - lvl) * 0.12; if (Math.abs(tgt - lvl) < 0.01) { lvl = tgt; clearInterval(ft); }
      if (window.setVolMul) setVolMul(lvl);
    }, 200);
  };
  const sleep = () => { document.body.classList.add("sleep"); fade(0.25); };
  const wake = () => {
    if (document.body.classList.contains("sleep")) { document.body.classList.remove("sleep"); fade(1); }
    clearTimeout(idle); idle = setTimeout(sleep, (cfg("sleepMinutes") || 8) * 6e4);
  };
  ["mousemove", "keydown", "pointerdown", "wheel", "touchstart"].forEach(ev => addEventListener(ev, wake, { passive: true }));
  wake();
  const late = () => { const h = new Date().getHours(); document.body.classList.toggle("late", h >= 22 || h < 6); };
  late(); setInterval(late, 3e5);

  // ----- 3. фотопроявка отключена: изображения появляются без красного фильтра.

  // ----- 4. пишущая машинка: записки печатаются без звука
  let tw;
  const prev = window.openModal, cm = window.closeModal;
  window.openModal = (t, x) => {
    prev(t, ""); const p = $("#modal p"), s = String(x || ""); clearInterval(tw); p.textContent = "";
    let i = 0; const d = Math.max(12, Math.min(40, 6000 / Math.max(s.length, 1)));
    tw = setInterval(() => {
  p.textContent = s.slice(0, ++i);
  if (i >= s.length) clearInterval(tw);
}, d);
    p.onpointerdown = () => { clearInterval(tw); p.textContent = s; };
  };
  window.closeModal = () => { clearInterval(tw); cm(); };
})();

} catch (e) { console.error("[extras4.js]", e); }
