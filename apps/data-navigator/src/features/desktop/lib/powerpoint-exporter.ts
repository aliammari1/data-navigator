import type { ReadingBlock, ReadingImage } from "@/features/desktop/screens/OfficeReadingView";
import type { ExecutiveThemeId } from "@/features/desktop/screens/PowerPointEditingWorkspace";

export interface SlideThemeSvgColors {
  bgStart: string;
  bgEnd: string;
  text: string;
  subtext: string;
  accent: string;
  border: string;
  badgeBg: string;
}

export const THEME_SVG_COLORS: Record<ExecutiveThemeId, SlideThemeSvgColors> = {
  classic: {
    bgStart: "#ffffff",
    bgEnd: "#ffffff",
    text: "#0f172a",
    subtext: "#475569",
    accent: "#ea580c",
    border: "#e2e8f0",
    badgeBg: "#ffedd5",
  },
  navy: {
    bgStart: "#020617",
    bgEnd: "#172554",
    text: "#ffffff",
    subtext: "#94a3b8",
    accent: "#38bdf8",
    border: "#1e293b",
    badgeBg: "#0c4a6e",
  },
  emerald: {
    bgStart: "#0c0a09",
    bgEnd: "#064e3b",
    text: "#f0fdf4",
    subtext: "#a7f3d0",
    accent: "#34d399",
    border: "#065f46",
    badgeBg: "#064e3b",
  },
  slate: {
    bgStart: "#18181b",
    bgEnd: "#09090b",
    text: "#f4f4f5",
    subtext: "#a1a1aa",
    accent: "#fbbf24",
    border: "#27272a",
    badgeBg: "#27272a",
  },
};

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function generateSlideSvg(
  page: number,
  blocks: ReadingBlock[],
  images: ReadingImage[] = [],
  themeId: ExecutiveThemeId = "classic",
): string {
  const colors = THEME_SVG_COLORS[themeId] ?? THEME_SVG_COLORS.classic;
  const slideBlocks = blocks.filter((b) => b.page === page);
  const slideImages = images.filter((img) => img.page === page);

  const gradId = `slide-grad-${page}-${themeId}`;
  const isGradient = colors.bgStart !== colors.bgEnd;

  let elementsSvg = "";

  // Render images
  for (const img of slideImages) {
    const box = img.box ?? { left: 10, top: 20, width: 80, height: 60 };
    const x = (box.left * 960) / 100;
    const y = (box.top * 540) / 100;
    const w = (box.width * 960) / 100;
    const h = (box.height * 540) / 100;
    elementsSvg += `  <image href="${escapeXml(img.src)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" />\n`;
  }

  // Render text blocks
  slideBlocks.forEach((block, idx) => {
    const box = block.box ?? {
      left: 8,
      top: Math.min(76, 12 + idx * 16),
      width: 84,
      height: 14,
    };
    const x = (box.left * 960) / 100;
    const y = (box.top * 540) / 100;
    const w = (box.width * 960) / 100;
    const isHeading = block.heading;

    const lines = block.text.split("\n").filter((l) => l.trim().length > 0);
    const fontSize = isHeading ? 26 : 16;
    const lineHeight = isHeading ? 32 : 22;
    const textColor = isHeading ? colors.text : colors.subtext;
    const fontWeight = isHeading ? "bold" : "normal";

    elementsSvg += `  <!-- Block ${idx} (${isHeading ? "Heading" : "Text"}) -->\n`;
    elementsSvg += `  <g transform="translate(${x}, ${y})">\n`;

    if (isHeading) {
      // Accent pill/indicator
      elementsSvg += `    <rect x="-14" y="6" width="5" height="${lineHeight * Math.max(1, lines.length) - 8}" rx="2.5" fill="${colors.accent}" />\n`;
    }

    lines.forEach((line, lineIdx) => {
      const lineY = (lineIdx + 1) * lineHeight;
      elementsSvg += `    <text x="0" y="${lineY}" fill="${textColor}" font-size="${fontSize}" font-weight="${fontWeight}" font-family="system-ui, -apple-system, sans-serif">${escapeXml(line)}</text>\n`;
    });
    elementsSvg += `  </g>\n`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    ${
      isGradient
        ? `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${colors.bgStart}" />
      <stop offset="100%" stop-color="${colors.bgEnd}" />
    </linearGradient>`
        : ""
    }
    <filter id="card-shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-opacity="0.1" />
    </filter>
  </defs>

  <!-- Background -->
  <rect width="960" height="540" fill="${isGradient ? `url(#${gradId})` : colors.bgStart}" rx="12" stroke="${colors.border}" stroke-width="1" />

  <!-- Top Decorative Accent Bar -->
  <rect x="0" y="0" width="960" height="6" fill="${colors.accent}" />

  <!-- Content Elements -->
${elementsSvg}
  <!-- Footer & Page Badge -->
  <rect x="830" y="495" width="95" height="26" rx="13" fill="${colors.badgeBg}" />
  <text x="877" y="512" fill="${colors.text}" font-size="11" font-weight="600" font-family="system-ui, sans-serif" text-anchor="middle">Diapo ${page}</text>
</svg>`;
}

export function generatePresentationHtmlCarousel(
  pages: number[],
  blocks: ReadingBlock[],
  images: ReadingImage[] = [],
  themeId: ExecutiveThemeId = "classic",
  presentationTitle = "Présentation Exécutive",
): string {
  const colors = THEME_SVG_COLORS[themeId] ?? THEME_SVG_COLORS.classic;

  const slidesSvg = pages.map((page) => ({
    page,
    svg: generateSlideSvg(page, blocks, images, themeId),
  }));

  const jsonSlides = JSON.stringify(slidesSvg.map((s) => s.svg));

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(presentationTitle)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0f172a;
      color: #f8fafc;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 1.5rem;
    }
    header {
      width: 100%;
      max-width: 1080px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 1rem;
      border-bottom: 1px solid #1e293b;
    }
    h1 {
      font-size: 1.25rem;
      font-weight: 600;
      color: #f1f5f9;
    }
    .badge {
      font-size: 0.75rem;
      font-weight: 600;
      padding: 0.25rem 0.65rem;
      border-radius: 9999px;
      background: #ea580c;
      color: #fff;
    }
    main {
      flex: 1;
      width: 100%;
      max-width: 1080px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 1.5rem 0;
    }
    .slide-stage {
      width: 100%;
      max-width: 960px;
      aspect-ratio: 16 / 9;
      background: #000;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 20px 40px -15px rgba(0,0,0,0.7);
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }
    .slide-stage svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .controls {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-top: 1.25rem;
    }
    button {
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid #334155;
      padding: 0.5rem 1rem;
      border-radius: 6px;
      font-size: 0.875rem;
      font-weight: 500;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      transition: background 0.15s, border-color 0.15s;
    }
    button:hover {
      background: #334155;
      border-color: #475569;
    }
    button:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .carousel-strip {
      width: 100%;
      max-width: 1080px;
      display: flex;
      gap: 0.75rem;
      overflow-x: auto;
      padding: 1rem 0;
    }
    .thumb-card {
      width: 130px;
      aspect-ratio: 16 / 9;
      border-radius: 6px;
      border: 2px solid #334155;
      background: #1e293b;
      cursor: pointer;
      overflow: hidden;
      flex-shrink: 0;
      transition: border-color 0.15s, transform 0.15s;
    }
    .thumb-card.active {
      border-color: #ea580c;
      transform: scale(1.05);
    }
    .thumb-card svg {
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    .counter {
      font-size: 0.875rem;
      font-weight: 600;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <header>
    <h1>${escapeXml(presentationTitle)}</h1>
    <span class="badge">${escapeXml(colors.accent.toUpperCase())} · ${pages.length} Diapositives</span>
  </header>

  <main>
    <div class="slide-stage" id="slide-stage"></div>
    <div class="controls">
      <button id="prev-btn" onclick="goPrev()">← Précédente</button>
      <span class="counter" id="counter">1 / ${pages.length}</span>
      <button id="next-btn" onclick="goNext()">Suivante →</button>
      <button onclick="toggleFullscreen()">⛶ Plein écran</button>
    </div>
  </main>

  <div class="carousel-strip" id="carousel-strip"></div>

  <script>
    const slides = ${jsonSlides};
    let currentIndex = 0;

    function render() {
      document.getElementById('slide-stage').innerHTML = slides[currentIndex];
      document.getElementById('counter').innerText = (currentIndex + 1) + ' / ' + slides.length;
      document.getElementById('prev-btn').disabled = currentIndex === 0;
      document.getElementById('next-btn').disabled = currentIndex === slides.length - 1;

      // Update thumbnails
      const strip = document.getElementById('carousel-strip');
      strip.innerHTML = '';
      slides.forEach((s, idx) => {
        const thumb = document.createElement('div');
        thumb.className = 'thumb-card' + (idx === currentIndex ? ' active' : '');
        thumb.innerHTML = s;
        thumb.onclick = () => { currentIndex = idx; render(); };
        strip.appendChild(thumb);
      });
    }

    function goPrev() {
      if (currentIndex > 0) {
        currentIndex--;
        render();
      }
    }

    function goNext() {
      if (currentIndex < slides.length - 1) {
        currentIndex++;
        render();
      }
    }

    function toggleFullscreen() {
      const stage = document.getElementById('slide-stage');
      if (!document.fullscreenElement) {
        stage.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') goPrev();
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') goNext();
    });

    render();
  </script>
</body>
</html>`;
}

export function generatePresentationJson(
  pages: number[],
  blocks: ReadingBlock[],
  images: ReadingImage[] = [],
  themeId: ExecutiveThemeId = "classic",
): string {
  const data = {
    exportedAt: new Date().toISOString(),
    theme: themeId,
    slideCount: pages.length,
    pages: pages.map((page) => ({
      page,
      blocks: blocks.filter((b) => b.page === page),
      images: images.filter((img) => img.page === page),
    })),
  };
  return JSON.stringify(data, null, 2);
}
