/** Documentos com o logótipo no canto superior esquerdo: PDF (impressão) e Excel. */

export type DocLang = 'pt' | 'en';
export type DocSection = { heading: string; rows: (string | number)[][]; html?: string };

const FIRM = 'Moreira Rêgo Advogado';
const PLACE = 'Beira, Moçambique';

async function logoDataUrl() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}logo.png`);
    if (!res.ok) return '';
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

function esc(v: string | number) {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function plain(v: string | number) {
  return esc(String(v).replace(/\u00A0/g, ' '));
}

function table(rows: (string | number)[][], lang: DocLang) {
  if (rows.length === 0) return `<p class="empty">${lang === 'en' ? 'No data.' : 'Sem dados.'}</p>`;
  const [head, ...body] = rows;
  const width = head.length || 1;
  const cols = head.map(() => `<col style="width:${(100 / width).toFixed(2)}%" />`).join('');
  const th = head.map((c) => `<th>${plain(c)}</th>`).join('');
  const tr = body.map((r) => {
    const cells = Array.from({ length: width }, (_, i) => r[i] ?? '');
    return `<tr>${cells.map((c) => `<td>${plain(c)}</td>`).join('')}</tr>`;
  }).join('');
  return `<table class="sheet"><colgroup>${cols}</colgroup><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;
}

function documentHtml(title: string, sections: DocSection[], logo: string, when: string, lang: DocLang) {
  const blocks = sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.html ?? table(s.rows, lang)}`).join('');
  const mark = logo
    ? `<img src="${logo}" alt="Moreira Rêgo" width="64" height="64" />`
    : `<div class="mark">MR</div>`;
  return `<!DOCTYPE html><html lang="${lang === 'en' ? 'en' : 'pt-MZ'}"><head><meta charset="utf-8" />
<title>${esc(title)} · ${FIRM}</title>
<style>
  @page { size: A4 landscape; margin: 12mm 10mm; }
  body { font-family: "Segoe UI", Calibri, sans-serif; color: #1c1730; margin: 0; }
  .head { display: flex; align-items: flex-start; gap: 14px; border-bottom: 2px solid #811F36; padding-bottom: 12px; margin-bottom: 18px; }
  .head > div { min-width: 0; }
  img, .mark { width: 64px; height: 64px; object-fit: contain; background: #fff; flex: 0 0 64px; }
  .mark { display: grid; place-items: center; color: #811F36; font-weight: 800; border: 1px solid #811F36; }
  h1 { font-size: 18px; margin: 0; color: #811F36; }
  .place { margin: 2px 0 0; color: #5e596c; font-size: 12px; }
  .doc-title { margin: 8px 0 0; font-size: 15px; }
  h2 { font-size: 13px; margin: 18px 0 6px; color: #811F36; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10.5px; }
  th, td { border: 1px solid #e4e0ea; padding: 5px 6px; text-align: left; vertical-align: top; white-space: normal; overflow-wrap: break-word; word-wrap: break-word; word-break: break-word; line-height: 1.35; }
  th { background: #f7f2f4; color: #811F36; font-size: 9.5px; }
  thead { display: table-header-group; }
  tr, td, th { break-inside: avoid; page-break-inside: avoid; }
  tr:nth-child(even) td { background: #faf9fb; }
  td.ord { text-align: center; }
  td.money { text-align: right; }
  td.banner { background: #811F36 !important; color: #fff; font-weight: 700; text-align: center; letter-spacing: .03em; word-break: normal; }
  .empty { color: #5e596c; font-size: 12px; }
</style></head><body>
<header class="head">${mark}<div><h1>${FIRM}</h1><p class="place">${PLACE}</p><p class="doc-title">${esc(title)}</p><p class="place">${esc(when)}</p></div></header>
${blocks}
</body></html>`;
}

function stamp(lang: DocLang) {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'pt-PT', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Maputo' }).format(new Date());
}

function writeAndPrint(target: Document, html: string) {
  target.open();
  target.write(html);
  target.close();
}

/** Abre só o documento. No telemóvel, imprimir a página do escritório guardava os botões e os formulários. */
export async function exportPdf(title: string, sections: DocSection[], lang: DocLang = 'pt') {
  const popup = window.open('', '_blank');
  const html = documentHtml(title, sections, await logoDataUrl(), stamp(lang), lang);
  if (popup && !popup.closed) {
    writeAndPrint(popup.document, html);
    const go = () => { popup.focus(); popup.print(); };
    popup.addEventListener('load', go);
    window.setTimeout(go, 400);
    return true;
  }
  const frame = document.createElement('iframe');
  frame.setAttribute('title', title);
  frame.style.cssText = 'position:fixed;left:0;top:0;width:1123px;height:794px;border:0;z-index:-1';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) { frame.remove(); return false; }
  writeAndPrint(doc, html);
  window.setTimeout(() => { frame.contentWindow?.focus(); frame.contentWindow?.print(); }, 400);
  window.setTimeout(() => frame.remove(), 120000);
  return false;
}

export async function exportExcel(filename: string, title: string, sections: DocSection[], lang: DocLang = 'pt') {
  const html = documentHtml(title, sections, await logoDataUrl(), stamp(lang), lang);
  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
