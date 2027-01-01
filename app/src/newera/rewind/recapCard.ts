/**
 * The Rewind 2026 recap card: a 1080 × 1350 PNG drawn on a canvas in the page.
 *
 * Nothing leaves the device: the card is composed from the same Rewind data the
 * story shows, encoded by the browser and handed to the download or the share
 * sheet (the phone's native share, with the image attached, where the browser
 * can share files; a plain download everywhere else).
 *
 * `recapText` is the pure half — what the card says — so the wording is tested
 * without a canvas.
 */

import { formatListeningTime, formatNumber, songArtist, type Rewind2026Data } from './replay';

export const RECAP_WIDTH = 1080;
export const RECAP_HEIGHT = 1350;

export interface RecapText {
  eyebrow: string;
  title: string;
  detail: string;
  stat: string;
  statLabel: string;
  rows: { label: string; value: string }[];
  footer: string;
}

/** What the card says, in reading order. */
export function recapText(rewind: Rewind2026Data): RecapText {
  const listened = formatListeningTime(rewind.minutes);
  const topSong = rewind.topSongs[0];
  const topArtist = rewind.topArtists.find((artist) => artist.plays > 0) ?? rewind.topArtists[0];
  const rows: { label: string; value: string }[] = [];
  if (topSong) rows.push({ label: 'Top song', value: `${topSong.track.title} — ${songArtist(topSong.track)}` });
  if (topArtist) rows.push({ label: 'Top artist', value: topArtist.name });
  if (rewind.moods.length) rows.push({ label: 'Your moods', value: rewind.moods.join(' · ') });
  return {
    eyebrow: `ANXHIFY REWIND ${rewind.year}`,
    title: rewind.personality.title,
    detail: rewind.personality.detail,
    stat: listened ?? `${formatNumber(rewind.plays)} plays`,
    statLabel: listened ? 'LISTENED IN 2026' : 'PLAYS IN 2026',
    rows: rows.slice(0, 3),
    footer: 'anxhify.anxhora.shop · New Era 2027',
  };
}

export function recapFilename(rewind: Pick<Rewind2026Data, 'year'>): string {
  return `anxhify-rewind-${rewind.year}.png`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Greedy wrap by measured width, at most [maxLines] lines (the last one gets an ellipsis). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const attempt = line ? `${line} ${word}` : word;
    if (ctx.measureText(attempt).width <= maxWidth || !line) {
      line = attempt;
      continue;
    }
    lines.push(line);
    line = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.length && lines.length) {
    const last = lines[maxLines - 1] ?? '';
    if (ctx.measureText(last).width > maxWidth) {
      let cut = last;
      while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
      lines[maxLines - 1] = `${cut}…`;
    }
  }
  return lines;
}

const FONT = '"DM Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Draws the card. Throws when the browser has no 2D canvas. */
export function drawRecapCard(ctx: CanvasRenderingContext2D, rewind: Rewind2026Data): void {
  const { width: W, height: H } = { width: RECAP_WIDTH, height: RECAP_HEIGHT };
  const text = recapText(rewind);

  const base = ctx.createLinearGradient(0, 0, W, H);
  base.addColorStop(0, '#05050d');
  base.addColorStop(0.55, '#0a0618');
  base.addColorStop(1, '#03040a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Aurora: violet from the top-left, ice blue from the bottom-right.
  const glows: [number, number, number, string][] = [
    [W * 0.18, H * 0.12, W * 0.72, 'rgba(139, 92, 246, 0.55)'],
    [W * 0.92, H * 0.86, W * 0.6, 'rgba(56, 189, 248, 0.36)'],
    [W * 0.5, H * 0.52, W * 0.55, 'rgba(217, 70, 239, 0.18)'],
  ];
  for (const [cx, cy, radius, colour] of glows) {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  // The glass card everything sits on.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  roundRect(ctx, 64, 64, W - 128, H - 128, 56);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  roundRect(ctx, 64, 64, W - 128, H - 128, 56);
  ctx.stroke();

  const left = 128;
  const right = W - 128;
  let y = 190;

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#c4b5fd';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(text.eyebrow.split('').join('\u2009'), left, y);
  y += 46;

  // The year.
  const yearFont = `800 210px ${FONT}`;
  ctx.font = yearFont;
  const yearGradient = ctx.createLinearGradient(left, y, right, y + 200);
  yearGradient.addColorStop(0, '#ffffff');
  yearGradient.addColorStop(0.45, '#c4b5fd');
  yearGradient.addColorStop(1, '#67e8f9');
  ctx.fillStyle = yearGradient;
  ctx.fillText(String(rewind.year), left - 6, y + 196);
  y += 236;

  // The headline stat.
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 96px ${FONT}`;
  ctx.fillText(text.stat, left, y + 96);
  y += 128;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(text.statLabel, left, y + 18);
  y += 78;

  // Top song / artist / moods.
  for (const row of text.rows) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText(row.label.toUpperCase(), left, y + 22);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.font = `700 36px ${FONT}`;
    const lines = wrap(ctx, row.value, right - left - 40, 2);
    ctx.fillText(lines[0] ?? '', left + 260, y + 24);
    if (lines[1]) ctx.fillText(lines[1], left + 260, y + 66);
    y += lines.length > 1 ? 104 : 66;
  }

  // The personality, near the bottom, over its own glass pill.
  const boxTop = H - 330;
  ctx.fillStyle = 'rgba(139, 92, 246, 0.2)';
  roundRect(ctx, 96, boxTop, W - 192, 176, 40);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText('MUSIC PERSONALITY', left, boxTop + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText(text.title, left, boxTop + 108);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.font = `400 25px ${FONT}`;
  const detail = wrap(ctx, text.detail, W - 192 - 64, 2);
  ctx.fillText(detail[0] ?? '', left, boxTop + 148);
  if (detail[1]) ctx.fillText(detail[1], left, boxTop + 176);

  // Footer.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(text.footer, left, H - 96);
}

/** Encodes the card as a PNG. Throws when the browser has no 2D canvas. */
export async function renderRecapCard(rewind: Rewind2026Data): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = RECAP_WIDTH;
  canvas.height = RECAP_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t draw the recap card.');
  drawRecapCard(ctx, rewind);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The recap card could not be saved.'))), 'image/png');
  });
}

/** The card as a file, for the share sheet. */
export async function recapFile(rewind: Rewind2026Data): Promise<File> {
  const blob = await renderRecapCard(rewind);
  return new File([blob], recapFilename(rewind), { type: 'image/png' });
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'failed';

/**
 * Share the card: the native sheet with the image attached where the browser
 * can (phones), a download everywhere else. A dismissed sheet is not an error.
 */
export async function shareRecapCard(rewind: Rewind2026Data): Promise<ShareOutcome> {
  try {
    const file = await recapFile(rewind);
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: `ANXHIFY Rewind ${rewind.year}`, text: `My ${rewind.year} in music — ANXHIFY Rewind` });
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      }
    }
    saveBlob(file, recapFilename(rewind));
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

export async function downloadRecapCard(rewind: Rewind2026Data): Promise<boolean> {
  try {
    saveBlob(await renderRecapCard(rewind), recapFilename(rewind));
    return true;
  } catch {
    return false;
  }
}
