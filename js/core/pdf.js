// Kleiner eigener PDF-Baustein (Wunsch von Max: PDF direkt im Browser, ohne fremde Bibliothek).
// Kann: Seiten, Rechtecke (auch abgerundet), Linien, Text in Helvetica/Helvetica-Bold, Farben, Zuschneiden.
// Koordinaten in Punkt (1/72 Zoll), Ursprung oben links (wird intern auf PDF umgerechnet).
// Text wird in WinAnsi kodiert, damit Umlaute, ß, „…“ und – richtig erscheinen.

export const A4_QUER = { w: 841.89, h: 595.28 };

// Unicode → WinAnsi (Windows-1252) für die Zeichen zwischen 0x80 und 0x9F
const WIN = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
/** Text als PDF-String-Inhalt: Klammern/Backslash maskiert, Nicht-ASCII als Oktal-Escape. */
export function pdfText(s) {
  let out = '';
  for (const ch of String(s).replace('−', '-')) {
    let c = ch.codePointAt(0);
    if (ch === '−') c = 0x2d;
    else if (WIN[ch]) c = WIN[ch];
    else if (c > 0xff || (c >= 0x80 && c < 0xa0)) c = 0x3f; // „?“ für Unbekanntes
    if (ch === '(' || ch === ')' || ch === '\\') out += `\\${ch}`;
    else if (c < 0x20 || c > 0x7e) out += `\\${c.toString(8).padStart(3, '0')}`;
    else out += String.fromCharCode(c);
  }
  return out;
}

/** „#e5484d“ → [r,g,b] 0..1 */
export const rgb = (hex) => { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
/** Farbe mit Weiß mischen: t = Anteil der Farbe (0..1). */
export const tint = (hex, t) => rgb(hex).map((v) => 1 - (1 - v) * t);
const col = (c) => (typeof c === 'string' ? rgb(c) : c).map((v) => +v.toFixed(3)).join(' ');
const n = (v) => +v.toFixed(2);

// Textbreite: im Browser per Canvas (Helvetica bzw. metrisch gleiche Arial), sonst grob geschätzt
let ctx = null;
export function breite(text, size, bold = false) {
  try {
    ctx ||= (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')).getContext('2d');
    ctx.font = `${bold ? 'bold ' : ''}${size}px Helvetica, Arial, sans-serif`;
    return ctx.measureText(String(text)).width;
  } catch { return String(text).length * size * (bold ? 0.56 : 0.52); }
}
/** Text kürzen (mit …), bis er in maxW passt. */
export function passend(text, size, maxW, bold = false) {
  let t = String(text);
  if (breite(t, size, bold) <= maxW) return t;
  while (t.length > 1 && breite(`${t}…`, size, bold) > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export class PDF {
  constructor(size = A4_QUER) { this.size = size; this.pages = []; }
  page() { this.ops = []; this.pages.push(this.ops); return this; }
  y(v) { return this.size.h - v; }
  fill(c) { this.ops.push(`${col(c)} rg`); return this; }
  stroke(c, w = 1) { this.ops.push(`${col(c)} RG ${n(w)} w`); return this; }
  rect(x, y, w, h, c) { this.fill(c).ops.push(`${n(x)} ${n(this.y(y + h))} ${n(w)} ${n(h)} re f`); return this; }
  // Pfad eines abgerundeten Rechtecks (r je Ecke: oben links, oben rechts, unten rechts, unten links)
  #rund(x, y, w, h, r) {
    const [a, b, c2, d] = Array.isArray(r) ? r : [r, r, r, r], k = 0.5523, Y = (v) => n(this.y(v)), X = n;
    return [
      `${X(x + a)} ${Y(y)} m`, `${X(x + w - b)} ${Y(y)} l`, `${X(x + w - b + b * k)} ${Y(y)} ${X(x + w)} ${Y(y + b - b * k)} ${X(x + w)} ${Y(y + b)} c`,
      `${X(x + w)} ${Y(y + h - c2)} l`, `${X(x + w)} ${Y(y + h - c2 + c2 * k)} ${X(x + w - c2 + c2 * k)} ${Y(y + h)} ${X(x + w - c2)} ${Y(y + h)} c`,
      `${X(x + d)} ${Y(y + h)} l`, `${X(x + d - d * k)} ${Y(y + h)} ${X(x)} ${Y(y + h - d + d * k)} ${X(x)} ${Y(y + h - d)} c`,
      `${X(x)} ${Y(y + a)} l`, `${X(x)} ${Y(y + a - a * k)} ${X(x + a - a * k)} ${Y(y)} ${X(x + a)} ${Y(y)} c`, 'h'
    ].join(' ');
  }
  rrect(x, y, w, h, r, c) { this.fill(c).ops.push(`${this.#rund(x, y, w, h, r)} f`); return this; }
  rrectStroke(x, y, w, h, r, c, lw = 0.8) { this.stroke(c, lw).ops.push(`${this.#rund(x, y, w, h, r)} S`); return this; }
  /** Alles bis endClip() wird auf das abgerundete Rechteck zugeschnitten. */
  clip(x, y, w, h, r) { this.ops.push(`q ${this.#rund(x, y, w, h, r)} W n`); return this; }
  endClip() { this.ops.push('Q'); return this; }
  line(x1, y1, x2, y2, c, w = 0.6) { this.stroke(c, w).ops.push(`${n(x1)} ${n(this.y(y1))} m ${n(x2)} ${n(this.y(y2))} l S`); return this; }
  /** Text; y = Grundlinie. align: 'l' | 'c' | 'r' (x ist dann Mitte bzw. rechter Rand). Gibt die Breite zurück. */
  text(t, x, y, { size = 10, bold = false, color = '#1b2a41', align = 'l' } = {}) {
    const w = breite(t, size, bold), x0 = align === 'c' ? x - w / 2 : align === 'r' ? x - w : x;
    this.fill(color).ops.push(`BT /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${n(x0)} ${n(this.y(y))} Td (${pdfText(t)}) Tj ET`);
    return w;
  }
  /** Fertige PDF-Datei als Text (nur ASCII, daher Zeichen = Bytes). */
  build(title = 'Dokument') {
    const objs = [];
    const add = (s) => { objs.push(s); return objs.length; };
    const cat = add(''), pages = add(''), f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const info = add(`<< /Title (${pdfText(title)}) /Producer (klassenblick) >>`);
    const kids = this.pages.map((ops) => {
      const body = ops.join('\n');
      const c = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
      return add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${n(this.size.w)} ${n(this.size.h)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`);
    });
    objs[cat - 1] = `<< /Type /Catalog /Pages ${pages} 0 R >>`;
    objs[pages - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n';
    const offs = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return out;
  }
  /** Als Blob (application/pdf). */
  blob(title) {
    const s = this.build(title), bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return new Blob([bytes], { type: 'application/pdf' });
  }
}
