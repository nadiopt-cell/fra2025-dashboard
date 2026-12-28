/** CSV export + PNG export (with the source caption drawn onto the image). */

function esc(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][], sep = ','): string {
  return [headers.map(esc).join(sep), ...rows.map((r) => r.map(esc).join(sep))].join('\r\n');
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  // BOM for Excel; semicolon separator for RU locale friendliness is avoided: use comma + quotes.
  const csv = '\uFEFF' + toCsv(headers, rows, ',');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : filename + '.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export interface PngMeta {
  title: string;
  subtitle?: string;
  source: string;
  filename: string;
  dark: boolean;
}

/** Compose title + chart + source caption onto a single PNG and trigger download. */
export function downloadPng(inst: any, meta: PngMeta) {
  if (!inst) return;
  try {
    const dataUrl: string = inst.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: meta.dark ? '#15221b' : '#ffffff' });
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const pad = 28 * scale;
      const titleH = 34 * scale;
      const subH = meta.subtitle ? 22 * scale : 0;
      const footH = 46 * scale;
      const w = img.width + pad * 2;
      const h = img.height + titleH + subH + footH + pad;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      const bg = meta.dark ? '#15221b' : '#ffffff';
      const ink = meta.dark ? '#e9efe9' : '#1f2924';
      const muted = meta.dark ? '#9bb0a2' : '#66736b';
      const line = meta.dark ? '#253a2f' : '#e2e6df';
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ink;
      ctx.font = `600 ${18 * scale}px "IBM Plex Sans", Inter, system-ui, sans-serif`;
      ctx.fillText(meta.title, pad, pad + 20 * scale);
      if (meta.subtitle) {
        ctx.fillStyle = muted;
        ctx.font = `${11.5 * scale}px "IBM Plex Sans", Inter, system-ui, sans-serif`;
        ctx.fillText(meta.subtitle, pad, pad + 28 * scale + 14 * scale);
      }
      const top = pad + titleH + subH;
      ctx.drawImage(img, pad, top);
      // footer
      const fy = top + img.height + 12 * scale;
      ctx.strokeStyle = line;
      ctx.lineWidth = 1 * scale;
      ctx.beginPath();
      ctx.moveTo(pad, fy);
      ctx.lineTo(w - pad, fy);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.font = `${10.5 * scale}px "IBM Plex Sans", Inter, system-ui, sans-serif`;
      ctx.fillText(meta.source, pad, fy + 20 * scale);
      ctx.textAlign = 'right';
      ctx.fillText('FAO FRA 2025 · CC BY 4.0', w - pad, fy + 20 * scale);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = (meta.filename || 'chart').replace(/\.png$/i, '') + '.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }, 'image/png');
    };
    img.src = dataUrl;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('PNG export failed', e);
  }
}
