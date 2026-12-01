// Единый модуль визуальных эффектов и цветовых тем.
(() => {
  const THEMES = new Set(["mono", "wine", "blue", "green"]);
  const root = document.documentElement;

  // Автоматическая подстройка под фотографии удалена: тема всегда выбирается вручную.
  window.setVisualTheme = key => {
    const theme = THEMES.has(key) ? key : "wine";
    root.dataset.theme = theme;
    return theme;
  };

  // Мягкое освещение от свечей на первой и четвёртой вкладках.
  try {
    const canvas = document.createElement("canvas");
    canvas.id = "lights";
    document.body.append(canvas);
    const ctx = canvas.getContext("2d");
    let width = 0, height = 0, color = "220,220,220", frame = 0;
    const fit = () => { width = canvas.width = innerWidth; height = canvas.height = innerHeight; };
    fit();
    addEventListener("resize", fit);

    (function animate(time) {
      if (!(frame++ % 60)) color = getComputedStyle(root).getPropertyValue("--fg").trim() || color;
      ctx.clearRect(0, 0, width, height);
      const body = document.body;
      const activeTab = ["#t0", null, null, "#t3"][Number(body.dataset.tab)];
      if (activeTab && !document.hidden && !body.classList.contains("dark")) {
        const dim = body.classList.contains("sleep") ? 0.5 : 1;
        document.querySelectorAll(activeTab + " .cd:not(.off) i").forEach((candle, index) => {
          const rect = candle.getBoundingClientRect();
          if (!rect.width) return;
          const x = rect.left + rect.width / 2, y = rect.top + rect.height * 0.6;
          const flicker = 0.75 + 0.25 * (Math.sin(time / 130 + index * 2.1) * 0.5 + Math.sin(time / 53 + index * 5.3) * 0.3 + Math.sin(time / 300 + index) * 0.2);
          const radius = 340 * flicker;
          const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
          gradient.addColorStop(0, `rgba(${color},${0.26 * flicker * dim})`);
          gradient.addColorStop(0.35, `rgba(${color},${0.09 * flicker * dim})`);
          gradient.addColorStop(1, `rgba(${color},0)`);
          ctx.fillStyle = gradient;
          ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        });
      }
      requestAnimationFrame(animate);
    })(0);
  } catch (error) {
    console.error("[effects.js] candle lighting:", error);
  }
})();
