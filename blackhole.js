(() => {
  "use strict";

  // Black Hole ASCII Animation
  // Остановка: window.blackHoleAnimation.stop()

  class BlackHole {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.count = width * height;

      this.kind = new Uint8Array(this.count);
      this.base = new Float32Array(this.count);
      this.amp = new Float32Array(this.count);
      this.phase = new Float32Array(this.count);
      this.speed = new Float32Array(this.count);
      this.starChar = new Array(this.count);

      this.palette = [];
      this.starPalette = [];

      this.buildPalette();

      const scale = Math.min(width / 2, height / 0.8);
      const innerRadius = 0.40;
      const outerRadius = 1.0;
      const photonRadius = 0.30;
      const inclination = 0.26;

      let seed = 7;

      const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = y * width + x;

          const u = (x - width / 2 + 0.5) / scale;
          const v = -(y - height / 2 + 0.5) * 2 / scale;

          const distance = Math.hypot(u, v);

          // Аккреционный диск
          let disk = 0;
          let diskPhase = 0;
          let diskSpeed = 0;

          const vy = v / inclination;
          const radius = Math.hypot(u, vy);

          if (
            radius >= innerRadius &&
            radius <= outerRadius &&
            (v < 0 || distance > photonRadius)
          ) {
            const t =
              (radius - innerRadius) /
              (outerRadius - innerRadius);

            const phi = Math.atan2(vy, u);

            disk =
              Math.pow(1 - t, 1.5) *
              (1 + 0.5 * Math.cos(phi));

            diskPhase = 2 * phi + 5 * radius;

            diskSpeed =
              1.4 / (radius * Math.sqrt(radius));
          }

          // Фотонное кольцо
          let ring = 0;
          let arc = 0;
          let halo = 0;

          if (distance > photonRadius * 0.97) {
            ring =
              0.9 *
              Math.exp(
                -Math.pow(
                  (distance - photonRadius) / 0.035,
                  2
                )
              );

            if (distance <= photonRadius + 0.32) {
              let q =
                (distance - photonRadius) / 0.32;

              q = Math.max(0, q);

              arc =
                0.85 * Math.pow(1 - q, 1.8);
            }

            const vertical =
              Math.max(0, v / distance);

            arc *=
              0.12 + 0.88 * Math.pow(vertical, 0.6);

            halo =
              Math.max(ring, arc) *
              (1 + 0.5 * u / distance);
          }

          if (halo > disk && halo > 0.03) {
            const phi = Math.atan2(v, u);

            const effectiveRadius =
              0.4 +
              Math.max(0, distance - photonRadius) * 1.6;

            this.kind[i] = 1;
            this.base[i] = halo;
            this.amp[i] = ring >= arc ? 0.08 : 0.30;

            this.phase[i] =
              2 * phi + 5 * effectiveRadius;

            this.speed[i] =
              1.4 /
              (effectiveRadius * Math.sqrt(effectiveRadius));

          } else if (disk > 0.03) {
            this.kind[i] = 1;
            this.base[i] = disk;
            this.amp[i] = 0.38;
            this.phase[i] = diskPhase;
            this.speed[i] = diskSpeed;

          } else if (
            distance > 0.7 &&
            random() < 0.012
          ) {
            this.kind[i] = 2;

            this.starChar[i] =
              random() < 1 / 3 ? "." : "·";

            this.phase[i] = random() * 6.28;
            this.speed[i] = 0.6 + random() * 1.2;
          }
        }
      }
    }

    // Цветовая палитра
    buildPalette() {
      const stops = [
        [0.00, 20, 4, 50],
        [0.15, 110, 18, 120],
        [0.35, 225, 40, 70],
        [0.55, 255, 120, 20],
        [0.75, 255, 205, 80],
        [1.00, 255, 252, 235]
      ];

      for (let k = 0; k < 64; k++) {
        const value = k / 63;

        let j = 0;

        while (
          j < stops.length - 2 &&
          value > stops[j + 1][0]
        ) {
          j++;
        }

        const t = Math.max(
          0,
          Math.min(
            1,
            (value - stops[j][0]) /
            (stops[j + 1][0] - stops[j][0])
          )
        );

        const rgb = [1, 2, 3].map(n =>
          Math.round(
            stops[j][n] +
            (stops[j + 1][n] - stops[j][n]) * t
          )
        );

        this.palette[k] =
          `rgb(${rgb.join(",")})`;
      }

      for (let k = 0; k < 8; k++) {
        const b = 70 + k * 22;

        this.starPalette[k] =
          `rgb(${Math.floor(b * 0.8)},` +
          `${Math.floor(b * 0.9)},${b})`;
      }
    }

    // Отрисовка ASCII-анимации
    render(time) {
      let html = "";
      let lastColor = "";
      let run = "";

      const flush = () => {
        if (run) {
          html += lastColor
            ? `<span style="color:${lastColor}">${run}</span>`
            : run;
        }

        run = "";
      };

      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          const i = y * this.width + x;
          const kind = this.kind[i];

          if (kind === 0) {
            run += " ";
            continue;
          }

          let character;
          let color;

          if (kind === 1) {
            const wave = Math.sin(
              this.phase[i] +
              this.speed[i] * time
            );

            let value =
              this.base[i] *
              (
                1 - this.amp[i] +
                this.amp[i] * (0.5 + 0.5 * wave)
              );

            value = Math.min(1, value);

            if (value > 0.72) {
              character = "█";
            } else if (value > 0.50) {
              character = "▓";
            } else if (value > 0.30) {
              character = "▒";
            } else if (value > 0.10) {
              character = "░";
            } else {
              character = " ";
            }

            color =
              this.palette[Math.floor(value * 63)];

          } else {
            const brightness =
              0.5 +
              0.5 *
              Math.sin(
                this.phase[i] +
                this.speed[i] * time
              );

            const level =
              Math.floor(brightness * 7.99);

            character = this.starChar[i];
            color = this.starPalette[level];
          }

          if (color !== lastColor) {
            flush();
            lastColor = color;
          }

          run += character;
        }

        flush();

        html += "\n";
        lastColor = "";
      }

      flush();

      return html;
    }
  }

 
// Запуск анимации внутри окна лаунчера
  function start(root) {
    const screen = document.createElement("pre");

    Object.assign(root.style, {
    position: "relative",
    width: "100%",
    height: "100%",
    minHeight: "100%",
    overflow: "hidden",
    boxSizing: "border-box",
    background: "#020108",
    display: "grid",
    placeItems: "center"
});

    Object.assign(screen.style, {
      margin: "0",
      padding: "0",
      color: "#fff",
      background: "transparent",
      fontFamily: 'Consolas, "Courier New", monospace',
      fontSize: "clamp(5px, 1.05vw, 14px)",
      lineHeight: "1.0",
      fontWeight: "400",
      whiteSpace: "pre",
      userSelect: "none"
    });

    root.appendChild(screen);

    let animation;
    let frame = 0;
    let startTime = performance.now();
    let lastWidth = 0;
    let lastHeight = 0;
    let stopped = false;

    // Адаптация под размер окна анимации
    const resize = () => {
      const availableWidth = root.clientWidth || window.innerWidth;
      const availableHeight = root.clientHeight || window.innerHeight;

      const fontSize = Math.max(
        5,
        Math.min(14, availableWidth * 0.0105)
      );

      screen.style.fontSize = `${fontSize}px`;

      const charWidth = fontSize * 0.602;
      const lineHeight = fontSize;

      const width = Math.max(
        20,
        Math.min(170, Math.floor(availableWidth / charWidth))
      );

      const height = Math.max(
        10,
        Math.min(60, Math.floor(availableHeight / lineHeight))
      );

      if (width !== lastWidth || height !== lastHeight) {
        lastWidth = width;
        lastHeight = height;
        animation = new BlackHole(width, height);
      }
    };

    // Главный цикл
    const draw = (now) => {
      if (stopped) return;

      resize();

      if (animation) {
        screen.innerHTML = animation.render(
          (now - startTime) / 1000
        );
      }

      frame = requestAnimationFrame(draw);
    };

    // Остановка анимации
    const stop = () => {
      if (stopped) return;

      stopped = true;

      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);

      screen.remove();
    };

    window.addEventListener("resize", resize);

    resize();
    frame = requestAnimationFrame(draw);

    // Возвращаем функцию остановки лаунчеру
    return stop;
  }

  // Регистрация в системе анимаций сайта
  window.registerSiteAnimation("blackhole", (root) => {
    return start(root);
  });

})();
