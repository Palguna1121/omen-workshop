import {
  CanvasTexture,
  ClampToEdgeWrapping,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

// Tekstur dibuat di browser dari canvas: tidak ada unduhan gambar tambahan.
const cache = new Map<string, Texture>();

function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) =>
    Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function make(
  key: string,
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat = true,
) {
  let texture = cache.get(key);
  if (texture) return texture;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!, width, height);
  texture = new CanvasTexture(canvas);
  texture.name = key;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.wrapS = texture.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  cache.set(key, texture);
  return texture;
}

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Ubin batu jalan masuk; satu tekstur = 2 m. */
export function pavingTexture() {
  return make("paving", 512, 512, (g, w, h) => {
    const rand = seeded(7);
    g.fillStyle = "#4a3c40";
    g.fillRect(0, 0, w, h);
    const rows = 5;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const cols = r % 2 ? 5 : 4;
      const sw = w / cols;
      const y = r * rh;
      for (let j = 0; j < cols; j++) {
        const base = ["#9a8584", "#8c7676", "#a38f88", "#7f6d72"][Math.floor(rand() * 4)];
        const color = shade(base, (rand() - 0.5) * 0.08);
        const start = (j + (r % 2) * 0.5) * sw;
        const grain = seeded(10 * r + j);
        const spots = Array.from({ length: 9 }, () => [grain() * (sw - 20) + 10, grain() * (rh - 20) + 10, 1 + grain() * 5]);
        // Sambungan kiri/kanan memakai keping dan bercak yang persis sama.
        for (let x = start; x > -sw; x -= w) {
          const tint = g.createLinearGradient(x,y,x+sw*.8,y+rh);
          tint.addColorStop(0,color);
          tint.addColorStop(.7,shade(base,-.012));
          tint.addColorStop(1,shade(base,-.055));
          g.fillStyle = tint;
          roundRect(g, x + 3, y + 3, sw - 6, rh - 6, 7);
          g.fill();
          g.fillStyle = "rgba(255,230,210,0.10)";
          roundRect(g, x + 6, y + 5, sw - 12, 5, 2);
          g.fill();
          g.fillStyle = "rgba(34,20,37,0.13)";
          roundRect(g, x + 7, y + rh - 10, sw - 14, 5, 2);
          g.fill();
          g.fillStyle = "rgba(40,25,35,0.08)";
          if ((j+3*r)%7===2) {
            g.beginPath();
            g.moveTo(x+sw*.43,y+3);
            g.lineTo(x+sw*.46,y+rh*.126);
            g.lineTo(x+sw*.39,y+rh*.23);
            g.lineTo(x+sw*.415,y+rh*.37);
            g.strokeStyle="rgba(44,31,32,.42)";
            g.lineWidth=.75; g.stroke();
          }
          for (const [dx, dy, radius] of spots) {
            g.beginPath();
            g.arc(x + dx, y + dy, radius, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }
  });
}

/** Papan kayu; satu tekstur = 2 m. */
export function plankTexture(tone: "warm" | "dark" = "warm") {
  return make(`planks-${tone}`, 512, 512, (g, w, h) => {
    const rand = seeded(tone === "warm" ? 11 : 13);
    const colors =
      tone === "warm"
        ? ["#a8724a", "#9c6842", "#b37d51", "#94603c"]
        : ["#5e3b2a", "#553424", "#664230", "#4d2f22"];
    const count = 8;
    // Seam positions also used by the physical relief generator.
    const cuts = [.68,.245,.523,.78,.45,.851,.334,.593];
    const pw = w / count;
    for (let i = 0; i < count; i++) {
      const base = colors[Math.floor(rand() * colors.length)];
      g.fillStyle = base;
      g.fillRect(i * pw, 0, pw, h);
      for (let k = 0; k < 14; k++) {
        g.strokeStyle = `rgba(50,25,15,${0.08 + rand() * 0.1})`;
        g.lineWidth = 1 + rand() * 1.5;
        const x = i * pw + rand() * pw;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.6, x + 2, h);
        g.stroke();
      }
      // Fine quarter-sawn growth rings and a few darker mineral streaks.
      g.save();
      g.beginPath();
      g.rect(i*pw, 0, pw, h);
      g.clip();
      for (let k=0;k<33;k++) {
        const grain = k*1.993;
        const dx = i*pw+rand()*pw;
        g.strokeStyle = k%3 ? "rgba(40,16,12,.128)" : "rgba(255,212,161,.15)";
        g.lineWidth = .32+rand()*.68;
        g.beginPath();
        g.moveTo(dx,0);
        for (let j=1;j<=36;j++) {
          const t = j/36, angle=2*Math.PI*t;
          g.lineTo(dx+1.7*Math.sin(angle*2+grain)*Math.sin(angle)+.58*Math.sin(angle*3),t*h);
        }
        g.stroke();
      }
      if (i===1 || i===6) for (let j=1;j<=5;j++) {
        g.strokeStyle="rgba(70,32,19,.34)";
        g.beginPath();
        g.ellipse((i+.47)*pw,((cuts[i]+.78)%1)*h,j*1.16,j*2.94,-.09,0,Math.PI*2);
        g.stroke();
      }
      g.restore();
      const cut = cuts[i]*h;
      for (const dx of [12, pw - 10]) {
        for (const dy of [-8, 11]) {
          const x = i * pw + dx;
          g.fillStyle = "rgba(40,20,16,0.52)";
          g.beginPath();
          g.arc(x, cut + dy, 2.4, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "rgba(255,217,173,0.5)";
          g.fillRect(x - 1, cut + dy - 1, 2, 1);
        }
      }
      g.fillStyle = "rgba(30,15,10,0.55)";
      g.fillRect(i * pw, cut, pw, 3);
      g.fillRect(i * pw, 0, 3, h);
      g.fillStyle = "rgba(255,220,180,0.08)";
      g.fillRect(i * pw + 3, 0, 3, h);
    }
  });
}

/** Genteng tanah liat gelap; satu tekstur = 1.2 m. */
export function roofTexture() {
  return make("roof", 256, 256, (g, w, h) => {
    const rand = seeded(5);
    g.fillStyle = "#211a26";
    g.fillRect(0, 0, w, h);
    const rows = 6;
    const cols = 6;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols + 1; c++) {
        const x = c * (w / cols) - (r % 2) * (w / cols / 2);
        const y = r * (h / rows);
        const grad = g.createLinearGradient(x, 0, x + w / cols, 0);
        const tint = (rand() - 0.5) * 0.06;
        grad.addColorStop(0, shade("#2f2836", tint));
        grad.addColorStop(0.5, shade("#4b4252", tint));
        grad.addColorStop(1, shade("#2a2331", tint));
        g.fillStyle = grad;
        roundRect(g, x + 1, y + 1, w / cols - 2, h / rows + 6, 10);
        g.fill();
      }
  });
}

/** Dinding batu penahan; satu tekstur = 2 m. */
export function stoneWallTexture() {
  return make("stonewall", 512, 512, (g, w, h) => {
    const rand = seeded(21);
    g.fillStyle = "#3d3036";
    g.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const rh = 40 + rand() * 40;
      let x = -rand() * 60;
      while (x < w) {
        const sw = 60 + rand() * 80;
        g.fillStyle = shade(
          ["#7d6a6b", "#6f5d61", "#8b7774", "#655458"][Math.floor(rand() * 4)],
          (rand() - 0.5) * 0.08,
        );
        roundRect(g, x + 3, y + 3, sw - 6, Math.min(rh, h - y) - 6, 12);
        g.fill();
        g.fillStyle = "rgba(255,220,200,0.06)";
        roundRect(g, x + 6, y + 5, sw - 14, 6, 3);
        g.fill();
        x += sw;
      }
      y += rh;
    }
  });
}

/** Plester kasar untuk dinding rumah. */
export function stuccoTexture() {
  return make("stucco", 256, 256, (g, w, h) => {
    const rand = seeded(3);
    g.fillStyle = "#f4efea";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${rand() > 0.5 ? "255,250,240" : "90,70,70"},${0.04 + rand() * 0.05})`;
      g.beginPath();
      g.arc(rand() * w, rand() * h, 1 + rand() * 6, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Karpet bermotif tenun. */
export function rugTexture(
  variant: "red" | "navy" = "red",
) {
  return make(
    `rug-${variant}`,
    512,
    512,
    (g, w, h) => {
      const [base, mid, accent, light] =
        variant === "red"
          ? ["#7c2430", "#a83a3a", "#e3a24a", "#ecdcc0"]
          : ["#242a52", "#3b3f7a", "#d0613a", "#e8d6b8"];
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = light;
      g.lineWidth = 10;
      g.strokeRect(22, 22, w - 44, h - 44);
      g.strokeStyle = accent;
      g.lineWidth = 6;
      g.strokeRect(44, 44, w - 88, h - 88);
      g.fillStyle = mid;
      g.fillRect(60, 60, w - 120, h - 120);
      g.save();
      g.translate(w / 2, h / 2);
      for (let ring = 4; ring > 0; ring--) {
        g.fillStyle = [light, accent, base, accent][ring - 1];
        g.beginPath();
        const s = ring * 42;
        g.moveTo(0, -s);
        g.lineTo(s, 0);
        g.lineTo(0, s);
        g.lineTo(-s, 0);
        g.closePath();
        g.fill();
      }
      g.restore();
      g.fillStyle = accent;
      for (let i = 0; i < 12; i++) {
        const t = 80 + i * ((w - 160) / 11);
        for (const [x, y] of [
          [t, 72],
          [t, h - 72],
          [72, t],
          [w - 72, t],
        ]) {
          g.beginPath();
          g.moveTo(x, y - 7);
          g.lineTo(x + 7, y);
          g.lineTo(x, y + 7);
          g.lineTo(x - 7, y);
          g.fill();
        }
      }
      drawEmblem(g, w / 2, h / 2, 53, base);
      g.strokeStyle = light;
      g.lineWidth = 2;
      g.setLineDash([3, 5]);
      g.strokeRect(32, 32, w - 64, h - 64);
      g.setLineDash([]);
      const rand = seeded(9);
      for (let i = 0; i < 3000; i++) {
        g.fillStyle = `rgba(0,0,0,${rand() * 0.06})`;
        g.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    false,
  );
}

/** Lambang Omen: tiga garis mata cyan di dalam hood bersudut. */
export function drawEmblem(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  stroke: string,
) {
  g.save();
  g.translate(cx, cy);
  g.scale(s / 100, s / 100);
  g.strokeStyle = g.fillStyle = stroke;
  g.lineWidth = 6;
  g.lineJoin = g.lineCap = "round";
  // Kerudung bersudut, lipatan simetris, tiga celah cahaya.
  g.stroke(new Path2D("M0-49 29-34 44 5 30 33 0 49-30 33-44 5-29-34Z M-42 8-21-13 0-21 21-13 42 8"));
  g.fill(new Path2D("M-21-3-12 1-10 22-18 14Z M-5-6 5-6 0 28Z M21-3 12 1 10 22 18 14Z"));
  g.restore();
}

/** Spanduk ungu dengan lambang. */
export function bannerTexture() {
  return make(
    "banner",
    256,
    512,
    (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#4a2183");
      grad.addColorStop(1, "#6a33b4");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#2b1150";
      g.fillRect(0, 0, w, 26);
      g.strokeStyle = "#c9a7ff";
      g.lineWidth = 5;
      g.strokeRect(16, 40, w - 32, h - 130);
      g.lineWidth = 2;
      g.strokeRect(25, 49, w - 50, h - 148);
      g.fillStyle = "#83e7ff";
      g.fill(new Path2D("M128 64l12 23-12 23-12-23Z M128 331l12 23-12 23-12-23Z"));
      g.stroke(new Path2D("M50 86H96 M160 86H206 M50 355H96 M160 355H206"));
      drawEmblem(g, w / 2, h * 0.43, 150, "#efe2ff");
      g.fillStyle = "#6a33b4";
      g.beginPath();
      g.moveTo(0, h - 70);
      g.lineTo(w / 2, h);
      g.lineTo(w, h - 70);
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.fill();
    },
    false,
  );
}

/** Pola rotan untuk lampion; dipakai sebagai alpha map. */
export function latticeTexture() {
  return make("lattice", 128, 128, (g, w, h) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#fff";
    g.lineWidth = 7;
    for (let i = -4; i < 8; i++) {
      g.beginPath();
      g.moveTo(i * 32, 0);
      g.lineTo(i * 32 + 128, h);
      g.stroke();
      g.beginPath();
      g.moveTo(i * 32 + 128, 0);
      g.lineTo(i * 32, h);
      g.stroke();
    }
  });
}

/** Layar monitor UI ungu/cyan. */
export function screenTexture(variant: 0 | 1 | 2 = 0) {
  return make(
    `screen-${variant}`,
    256,
    160,
    (g, w, h) => {
      const rand = seeded(30 + variant);
      g.fillStyle = "#0b0f2a";
      g.fillRect(0, 0, w, h);
      const grad = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w);
      grad.addColorStop(0, "rgba(120,70,255,0.35)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "#5fe9ff";
      g.lineWidth = 2;
      g.strokeRect(6, 6, w - 12, h - 12);
      if (variant === 0) {
        drawEmblem(g, w / 2, h / 2, 90, "#b88bff");
        g.fillStyle = "#5fe9ff";
        g.fillRect(w / 2 - 50, h - 30, 100, 4);
      } else {
        for (let i = 0; i < 9; i++) {
          g.fillStyle = i % 3 === 0 ? "#b88bff" : "#5fe9ff";
          g.globalAlpha = 0.5 + rand() * 0.5;
          g.fillRect(18, 18 + i * 14, 30 + rand() * (w * 0.55), 5);
        }
        g.globalAlpha = 1;
        g.strokeStyle = "#ff9b5c";
        g.beginPath();
        for (let x = 0; x < 70; x++)
          g.lineTo(w - 90 + x, h - 30 - Math.abs(Math.sin(x * 0.2 + variant)) * 30);
        g.stroke();
      }
    },
    false,
  );
}

/** Papan blueprint perjalanan. */
export function blueprintTexture() {
  return make(
    "blueprint",
    512,
    320,
    (g, w, h) => {
      g.fillStyle = "#14254a";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(120,200,255,0.18)";
      g.lineWidth = 1;
      for (let x = 0; x < w; x += 16) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      for (let y = 0; y < h; y += 16) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      g.strokeStyle = "#8fe3ff";
      g.lineWidth = 2;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = "#8fe3ff";
      g.font = "bold 22px monospace";
      g.fillText("WORKSHOP  /  SENJA", 30, 49);
      g.font = "14px monospace";
      g.fillText("OMEN   01", 401, 49);
      // Garasi isometrik dan jalur kristal di atas kisi gambar kerja.
      g.lineJoin = "round";
      g.fillStyle = "#253768";
      const garage = new Path2D("M108 151 245 96 376 151 376 211 244 265 108 211Z");
      g.fill(garage);
      g.stroke(garage);
      g.fillStyle = "#47387c";
      const roof = new Path2D("M88 152 245 86 396 151 245 216Z");
      g.fill(roof);
      g.stroke(roof);
      g.stroke(new Path2D("M245 216V265 M126 219V178L223 218V255 M282 247V217L309 206V236 M354 207V188L331 197V216Z"));
      g.strokeStyle = "#ceb6ff";
      g.stroke(new Path2D("M112 152 245 96 372 151 245 205Z M180 123 309 177 M178 177 310 123"));
      g.fillStyle = "#ffba62";
      g.fill(new Path2D("M132 185 217 220V227L132 192Z M132 197 217 232V239L132 204Z"));
      g.setLineDash([7, 5]);
      g.beginPath();
      const points = [[48, 226], [48, 144], [232, 66], [464, 144], [464, 225], [298, 288]];
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.setLineDash([]);
      for (const [x, y] of points) {
        g.fill(new Path2D(`M${x} ${y - 10}l7 10-7 10-7-10Z`));
      }
      drawEmblem(g, 58, 266, 45, "#c9b1ff");
      g.fillStyle = "#8fe3ff";
      for (let i = 0; i < 3; i++) g.fillRect(97, 266 + i * 10, 84 - i * 18, 4);
    },
    false,
  );
}

/** Sablon dua warna untuk seri poster Arcade Senja di dinding garasi. */
export function posterTexture(variant: 0 | 1 = 0) {
  return make(
    `poster-${variant}`,
    256,
    360,
    (g, w, h) => {
      const run = variant === 0;
      const ink = "#201534";
      const paper = "#fff2d1";
      const accent = run ? "#ffba62" : "#85f7e1";
      const body = run ? "#fe654f" : "#229eab";
      const paint = (d: string, color: string) => {
        g.fillStyle = color;
        g.fill(new Path2D(d));
      };
      const sky = g.createLinearGradient(0, 0, 0, 225);
      sky.addColorStop(0, run ? "#311943" : "#132747");
      sky.addColorStop(0.65, run ? "#cc426f" : "#28809b");
      sky.addColorStop(1, accent);
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      g.fillStyle = accent;
      g.beginPath();
      g.arc(162, 175, 65, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = sky;
      for (let i = 0; i < 5; i++) g.fillRect(94, 175 + 10 * i, 134, i + 2);
      paint("M0 190 40 143 91 200 127 170 161 199 211 145 256 183V240H0Z", run ? "#80365e" : "#355778");
      paint("M0 208 55 179 120 212 168 188 199 197 256 174V360H0Z", ink);
      g.fillStyle = paper;
      g.font = "italic 900 47px sans-serif";
      g.textAlign = "center";
      g.fillText(run ? "OPERASI" : "TURBO", w / 2, 60, 212);
      g.fillStyle = accent;
      g.font = "bold 25px sans-serif";
      g.fillText(run ? "BAYANGAN" : "TABRAK", w / 2, 92, 142);
      g.fillRect(25, 80, 30, 3);
      g.fillRect(201, 80, 30, 3);
      if (run) {
        // Arah diagonal dan kapsul Spike mengikuti lintasan lari.
        paint("M0 302 120 210H165L256 309V320H0Z", "#683458");
        paint("M0 295 118 210 123 210 0 311Z M250 320 162 210 169 210 256 303Z", body);
        paint("M25 318 132 210 135 210 56 318Z M174 318 151 210 155 210 201 318Z", accent);
        for (const [x, y, s] of [[63, 271, 1.18], [114, 231, 0.78], [174, 199, 0.54]]) {
          g.save();
          g.translate(x, y);
          g.scale(s, s);
          paint("M-18 16-13-15 0-27 13-15 18 16 10 22H-10Z", "#23283b");
          paint("M0-21 8-12 0 14-8-12Z", "#7ef8f8");
          paint("M-16 15-9 9-8 20ZM16 15 9 9 8 20Z", paper);
          g.restore();
        }
        drawEmblem(g, 76, 158, 55, paper);
      } else {
        // Lampu, ban dan bumper dibaca dari sudut rendah.
        paint("M0 250Q105 188 256 236V305L0 324Z", "#463768");
        paint("M0 295Q97 223 256 259V265Q97 229 0 314Z", paper);
        g.save();
        g.translate(130, 235);
        g.rotate(-0.11);
        paint("M-99 0-78-32-34-37-20-76 25-76 42-37 77-29 99 0 90 47-91 47Z", ink);
        drawEmblem(g, 2, -50, 44, accent);
        paint("M-91 1-48-22H47L91 1 81 29-82 29Z", body);
        paint("M-91 1-47-22H48L91 1Z M-94 37H94V44H-94Z", accent);
        paint("M-82 6-40 9-34 21-69 17Z M82 6 40 9 34 21 69 17Z", paper);
        paint("M-25 12H25L20 24H-20Z", ink);
        g.restore();
        g.fillStyle = accent;
        for (let i = 0; i < 24; i++) g.fillRect(8 + i * 10, 296 + (i % 2) * 10, 10, 10);
      }
      g.fillStyle = ink;
      g.fillRect(0, 318, w, h - 318);
      g.fillStyle = paper;
      g.font = "bold 14px monospace";
      g.fillText(`OMEN  /  ARCADE    0${variant + 1}`, w / 2, 341);
      g.strokeStyle = paper;
      g.lineWidth = 7;
      g.strokeRect(4, 4, w - 8, h - 8);
    },
    false,
  );
}

/** Panel kayu berukir di atas sofa. */
export function carvedTexture() {
  return make(
    "carved",
    256,
    256,
    (g, w, h) => {
      g.fillStyle = "#6b4028";
      g.fillRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      for (let i = 0; i < 12; i++) {
        g.rotate(Math.PI / 6);
        g.fillStyle = i % 2 ? "#8a5634" : "#4e2c1b";
        g.beginPath();
        g.ellipse(0, -62, 16, 46, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#a36a40";
      g.beginPath();
      g.arc(0, 0, 26, 0, Math.PI * 2);
      g.fill();
      g.restore();
      g.strokeStyle = "#3d2214";
      g.lineWidth = 12;
      g.strokeRect(6, 6, w - 12, h - 12);
    },
    false,
  );
}

/** Ikon hotspot: kotak kaca gelap, bingkai neon, glyph dari path SVG 24×24. */
export function hotspotTexture(path: string, color: string) {
  return make(
    `hotspot-${path}-${color}`,
    192,
    225,
    (g) => {
      const w = 256;
      g.scale(0.75, 0.75);
      g.shadowColor = color;
      g.shadowBlur = 18;
      g.fillStyle = "rgba(20,14,36,0.88)";
      roundRect(g, 24, 24, w - 48, w - 48, 44);
      g.fill();
      g.shadowBlur = 0;
      g.lineWidth = 9;
      g.strokeStyle = color;
      g.stroke();
      g.fillStyle = "rgba(20,14,36,0.88)";
      g.beginPath();
      g.moveTo(w / 2 - 26, w - 26);
      g.lineTo(w / 2, w + 18);
      g.lineTo(w / 2 + 26, w - 26);
      g.fill();
      g.beginPath();
      g.moveTo(w / 2 - 26, w - 24);
      g.lineTo(w / 2, w + 18);
      g.lineTo(w / 2 + 26, w - 24);
      g.stroke();
      g.save();
      g.translate(w / 2 - 66, w / 2 - 66);
      g.scale(5.5, 5.5);
      g.lineWidth = 1.6;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = "#ffffff";
      g.shadowColor = color;
      g.shadowBlur = 6;
      g.stroke(new Path2D(path));
      g.restore();
    },
    false,
  );
}

/** Papan neon "WORKSHOP / OMEN" dengan latar transparan (ikut bloom). */
export function neonSignTexture() {
  return make(
    "neon-sign",
    1024,
    512,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const tube = (text: string, y: number, size: number, color: string) => {
        g.font = `600 ${size}px Fredoka, "Arial Rounded MT Bold", sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.lineJoin = "round";
        for (const [blur, width, alpha] of [
          [40, 18, 0.35],
          [18, 10, 0.6],
        ] as const) {
          g.shadowColor = color;
          g.shadowBlur = blur;
          g.globalAlpha = alpha;
          g.strokeStyle = color;
          g.lineWidth = width;
          g.strokeText(text, w / 2, y);
        }
        g.globalAlpha = 1;
        g.shadowBlur = 6;
        g.lineWidth = 4;
        g.strokeStyle = "#ffffff";
        g.strokeText(text, w / 2, y);
      };
      tube("WORKSHOP", h * 0.3, 120, "#5fe9ff");
      tube("OMEN", h * 0.68, 200, "#b06bff");
      g.shadowColor = "#ffb35c";
      g.shadowBlur = 20;
      drawEmblem(g, w * 0.1, h * 0.68, 120, "#ffd29a");
      drawEmblem(g, w * 0.9, h * 0.68, 120, "#ffd29a");
    },
    false,
  );
}

/** Gumpalan lembut untuk uap/asap. */
export function puffTexture() {
  return make(
    "puff",
    64,
    64,
    (g, w, h) => {
      const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      grad.addColorStop(0, "rgba(255,255,255,0.9)");
      grad.addColorStop(0.5, "rgba(255,255,255,0.35)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    },
    false,
  );
}

/** Not musik ♪ untuk radio. */
export function noteTexture() {
  return make(
    "note",
    64,
    64,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#ffffff";
      g.shadowColor = "#8fb7ff";
      g.shadowBlur = 8;
      g.beginPath();
      g.ellipse(22, 46, 11, 8, -0.4, 0, Math.PI * 2);
      g.fill();
      g.fillRect(30, 12, 5, 34);
      g.beginPath();
      g.moveTo(35, 12);
      g.quadraticCurveTo(52, 18, 48, 32);
      g.quadraticCurveTo(46, 22, 35, 22);
      g.fill();
    },
    false,
  );
}

/** Layar kode bergulir untuk monitor yang menyala. */
export function codeTexture() {
  const texture = make("code", 256, 512, (g, w, h) => {
    const rand = seeded(77);
    g.fillStyle = "#0b0f2a";
    g.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 14) {
      let x = 10 + Math.floor(rand() * 4) * 14;
      const count = 1 + Math.floor(rand() * 4);
      for (let i = 0; i < count && x < w - 20; i++) {
        const len = 16 + rand() * 60;
        g.fillStyle = ["#5fe9ff", "#b88bff", "#ffb35c", "#9ff3c7", "#e6e1ff"][Math.floor(rand() * 5)];
        g.globalAlpha = 0.55 + rand() * 0.45;
        g.fillRect(x, y, len, 5);
        x += len + 8;
      }
    }
    g.globalAlpha = 1;
  });
  return texture;
}
