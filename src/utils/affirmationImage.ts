// Renders an affirmation as a downloadable PNG using <canvas>.
// No network required, works fully offline.

export interface AffirmationImageOptions {
  text: string;
  date: string; // pre-formatted, e.g. "April 28"
  author?: string;
}

const wrapText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? current + " " + w : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
};

export const buildAffirmationPng = ({
  text,
  date,
  author = "Julia Officials",
}: AffirmationImageOptions): string => {
  const W = 1080;
  const H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#fdf2f8"); // soft pink
  grad.addColorStop(0.5, "#ede9fe"); // lavender
  grad.addColorStop(1, "#e0f2fe"); // sky
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Decorative circles
  ctx.fillStyle = "rgba(236, 72, 153, 0.08)";
  ctx.beginPath();
  ctx.arc(120, 150, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(99, 102, 241, 0.10)";
  ctx.beginPath();
  ctx.arc(W - 100, H - 120, 220, 0, Math.PI * 2);
  ctx.fill();

  // Card
  const cardX = 80;
  const cardY = 120;
  const cardW = W - 160;
  const cardH = H - 240;
  const radius = 40;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.shadowColor = "rgba(15, 23, 42, 0.15)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Date label
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 28px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(date.toUpperCase(), W / 2, cardY + 110);

  // Sparkle marker
  ctx.fillStyle = "#a855f7";
  ctx.font = "48px serif";
  ctx.fillText("✦", W / 2, cardY + 175);

  // Heading "Today's Affirmation"
  ctx.fillStyle = "#64748b";
  ctx.font = "600 22px Inter, system-ui, sans-serif";
  ctx.fillText("TODAY'S AFFIRMATION", W / 2, cardY + 230);

  // Body text
  ctx.fillStyle = "#0f172a";
  ctx.font = "500 44px Georgia, 'Times New Roman', serif";
  const maxTextWidth = cardW - 160;
  const quoted = `"${text}"`;
  const lines = wrapText(ctx, quoted, maxTextWidth);
  const lineHeight = 64;
  const totalH = lines.length * lineHeight;
  const startY = cardY + cardH / 2 - totalH / 2 + 20;
  lines.forEach((ln, i) => {
    ctx.fillText(ln, W / 2, startY + i * lineHeight);
  });

  // Author
  ctx.fillStyle = "#64748b";
  ctx.font = "italic 26px Georgia, serif";
  ctx.fillText(`— By ${author}`, W / 2, cardY + cardH - 130);

  // Footer brand
  ctx.fillStyle = "#a855f7";
  ctx.font = "700 28px Inter, system-ui, sans-serif";
  ctx.fillText("Julia Hali", W / 2, H - 70);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 20px Inter, system-ui, sans-serif";
  ctx.fillText("Anonymous • Safe • Supportive", W / 2, H - 38);

  return canvas.toDataURL("image/png");
};

const roundRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

export const downloadAffirmationPng = (opts: AffirmationImageOptions) => {
  const dataUrl = buildAffirmationPng(opts);
  const a = document.createElement("a");
  const safeDate = opts.date.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  a.href = dataUrl;
  a.download = `julia-affirmation-${safeDate}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};
