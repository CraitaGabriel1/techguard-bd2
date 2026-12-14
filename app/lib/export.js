// =====================================================================
//  lib/export.js – EXPORTUL RAPOARTELOR în CSV, Excel (.xlsx) și PDF
//  (Etapa 5). Primește un raport (lib/rapoarte.js) + datele lui și scrie
//  fișierul direct în răspunsul HTTP (browserul îl descarcă).
//
//    CSV  – text simplu; separator „;” și virgulă zecimală, ca Excel-ul
//           în limba română să-l deschidă corect; BOM UTF-8 pentru diacritice
//    XLSX – pachetul „exceljs”: antet colorat, formate de număr/dată,
//           filtre pe coloane, rândul de antet înghețat, sumar
//    PDF  – pachetul „pdfkit”: logo, titlu, sumar, grafic, tabel pe mai
//           multe pagini (antetul tabelului se repetă), „Pagina X din Y”
// =====================================================================
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { text, fmt } = require('./rapoarte');

const ACCENT = '#00b0ba';                 // turcoazul TECHGUARD
const INCHIS = '#0f1218';
const FONT = path.join(__dirname, 'fonturi', 'Inter-Regular.otf');
const FONT_BOLD = path.join(__dirname, 'fonturi', 'Inter-Bold.otf');
const LOGO = path.join(__dirname, '..', 'public', 'img', 'logo.png');

// Numele fișierului: raport_vanzari-lunare_2026-12-14.pdf
function numeFisier(id, ext) {
  return `raport_${id}_${new Date().toISOString().slice(0, 10)}.${ext}`;
}

function antetDescarcare(res, id, ext, tip) {
  res.setHeader('Content-Type', tip);
  res.setHeader('Content-Disposition', `attachment; filename="${numeFisier(id, ext)}"`);
}

// Rândurile de informații de sub titlu (perioada, cine a generat raportul)
function informatii(raport, date, user) {
  const linii = [];
  if (date.perioada) linii.push(`Perioada: ${date.perioada.eticheta}`);
  if (date.filtreText) linii.push(date.filtreText);
  linii.push(`Generat de ${user.prenume} ${user.nume} (${user.rol}) la ${fmt.dataOra(new Date())}`);
  return linii;
}

// =====================================================================
// CSV
// =====================================================================
function csv(res, id, raport, date) {
  const camp = (v) => {
    const s = String(v ?? '');
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Numerele fără separator de mii (ca Excel să le recunoască drept numere)
  const valoare = (col, v) => {
    if (v === null || v === undefined) return '';
    if (['lei', 'nr', 'procent'].includes(col.tip)) return String(Number(v)).replace('.', ',');
    return text(col, v);
  };
  const linii = [
    raport.coloane.map(c => camp(c.titlu)).join(';'),
    ...date.randuri.map(r => raport.coloane.map(c => camp(valoare(c, r[c.cheie]))).join(';')),
  ];
  antetDescarcare(res, id, 'csv', 'text/csv; charset=utf-8');
  res.send('﻿' + linii.join('\r\n') + '\r\n');
}

// =====================================================================
// EXCEL (.xlsx)
// =====================================================================
async function xlsx(res, id, raport, date, user) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'TECHGUARD';
  wb.created = new Date();
  const ws = wb.addWorksheet(raport.titlu.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 0 }],
    pageSetup: { orientation: raport.orientare, fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });
  const nrCol = raport.coloane.length;

  // Titlu + informații
  ws.mergeCells(1, 1, 1, nrCol);
  Object.assign(ws.getCell(1, 1), { value: `TECHGUARD – Raport: ${raport.titlu}` });
  ws.getCell(1, 1).font = { size: 16, bold: true, color: { argb: 'FF0F1218' } };
  ws.getRow(1).height = 26;
  let rand = 2;
  for (const linie of informatii(raport, date, user)) {
    ws.mergeCells(rand, 1, rand, nrCol);
    ws.getCell(rand, 1).value = linie;
    ws.getCell(rand, 1).font = { size: 10, color: { argb: 'FF6B7489' } };
    rand++;
  }
  // Sumar (etichetă: valoare)
  rand++;
  for (const s of date.sumar) {
    ws.getCell(rand, 1).value = s.eticheta;
    ws.getCell(rand, 1).font = { color: { argb: 'FF6B7489' } };
    ws.mergeCells(rand, 2, rand, Math.max(2, Math.min(nrCol, 4)));
    ws.getCell(rand, 2).value = s.valoare;
    ws.getCell(rand, 2).font = { bold: true };
    rand++;
  }
  rand++;

  // Antetul tabelului
  const randAntet = rand;
  raport.coloane.forEach((c, i) => {
    const cel = ws.getCell(randAntet, i + 1);
    cel.value = c.titlu;
    cel.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B0BA' } };
    cel.alignment = { vertical: 'middle', horizontal: ['lei', 'nr', 'procent'].includes(c.tip) ? 'right' : 'left', wrapText: true };
    ws.getColumn(i + 1).width = Math.max(8, Math.round(c.latime * 1.1));
  });
  ws.getRow(randAntet).height = 22;

  // Datele – valorile rămân NUMERE / DATE reale (se pot însuma, sorta, filtra în Excel)
  const FORMAT = { lei: '#,##0.00', nr: '#,##0', procent: '0.0"%"', data: 'dd.mm.yyyy', dataOra: 'dd.mm.yyyy hh:mm', luna: 'mmm yyyy' };
  date.randuri.forEach((r, k) => {
    const row = ws.getRow(randAntet + 1 + k);
    raport.coloane.forEach((c, i) => {
      let v = r[c.cheie];
      if (v === null || v === undefined) v = null;
      else if (['lei', 'nr', 'procent'].includes(c.tip)) v = Number(v);
      else if (['data', 'dataOra', 'luna'].includes(c.tip)) v = new Date(v);
      else v = text(c, v);
      const cel = row.getCell(i + 1);
      cel.value = v;
      if (FORMAT[c.tip]) cel.numFmt = FORMAT[c.tip];
      if (k % 2 === 1) cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2FBFB' } };
    });
  });

  // Rândul de total pentru coloanele în lei (formulă SUM – se recalculează în Excel)
  if (date.randuri.length && raport.coloane.some(c => c.tip === 'lei' && !/medi|pret/i.test(c.cheie))) {
    const randTotal = randAntet + date.randuri.length + 1;
    ws.getCell(randTotal, 1).value = 'TOTAL';
    ws.getCell(randTotal, 1).font = { bold: true };
    raport.coloane.forEach((c, i) => {
      if (c.tip !== 'lei' || /medi|pret/i.test(c.cheie)) return;
      const litera = ws.getColumn(i + 1).letter;
      const cel = ws.getCell(randTotal, i + 1);
      cel.value = { formula: `SUM(${litera}${randAntet + 1}:${litera}${randTotal - 1})` };
      cel.numFmt = FORMAT.lei;
      cel.font = { bold: true };
      cel.border = { top: { style: 'thin', color: { argb: 'FF00B0BA' } } };
    });
  }

  ws.autoFilter = { from: { row: randAntet, column: 1 }, to: { row: randAntet, column: nrCol } };
  ws.views = [{ state: 'frozen', ySplit: randAntet }];

  antetDescarcare(res, id, 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await wb.xlsx.write(res);
  res.end();
}

// =====================================================================
// PDF
// =====================================================================
function pdf(res, id, raport, date, user) {
  const doc = new PDFDocument({ size: 'A4', layout: raport.orientare, margin: 36, bufferPages: true,
    info: { Title: `TECHGUARD – ${raport.titlu}`, Author: `${user.prenume} ${user.nume}` } });
  antetDescarcare(res, id, 'pdf', 'application/pdf');
  doc.pipe(res);
  doc.registerFont('normal', FONT);
  doc.registerFont('bold', FONT_BOLD);

  // Scurtează textul cu „…” dacă nu încape în lățimea coloanei (font-ul curent)
  const taie = (t, w) => {
    t = String(t ?? '');
    if (doc.widthOfString(t) <= w) return t;
    while (t.length > 1 && doc.widthOfString(t + '…') > w) t = t.slice(0, -1);
    return t + '…';
  };
  const stanga = doc.page.margins.left;
  const latime = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const jos = () => doc.page.height - doc.page.margins.bottom - 20;

  // ---- Antetul primei pagini: bandă închisă (ca pe site), logo, titlu ----
  const info = informatii(raport, date, user);
  const hAntet = 40 + info.length * 12 + 18;
  doc.rect(0, 0, doc.page.width, hAntet).fill(INCHIS);
  doc.rect(0, hAntet, doc.page.width, 3).fill(ACCENT);
  if (fs.existsSync(LOGO)) {
    try { doc.image(LOGO, stanga, (hAntet - 40) / 2, { height: 40 }); } catch { /* logo invalid – continuăm fără */ }
  }
  doc.font('bold').fontSize(18).fillColor('#ffffff').text(raport.titlu, stanga, 20, { width: latime, align: 'right' });
  doc.font('normal').fontSize(8.5).fillColor('#9aa3b5');
  info.forEach((linie, i) => doc.text(linie, stanga, 46 + i * 12, { width: latime, align: 'right' }));
  let y = hAntet + 20;

  // ---- Sumar: casete cu cifrele principale ----
  // Fontul valorii se micșorează automat până când textul încape în casetă
  const n = date.sumar.length;
  const spatiu = 10;
  const lCaseta = (latime - spatiu * (n - 1)) / n;
  date.sumar.forEach((s, i) => {
    const x = stanga + i * (lCaseta + spatiu);
    doc.roundedRect(x, y, lCaseta, 48, 6).fillAndStroke('#f2fbfb', '#bfe9ec');
    doc.font('normal').fontSize(7.5).fillColor('#6b7489');
    doc.text(taie(s.eticheta.toUpperCase(), lCaseta - 20), x + 10, y + 9, { lineBreak: false });
    let marime = 13;
    doc.font('bold').fontSize(marime);
    while (marime > 8 && doc.widthOfString(s.valoare) > lCaseta - 20) doc.fontSize(--marime);
    doc.fillColor(INCHIS).text(taie(s.valoare, lCaseta - 20), x + 10, y + 24, { lineBreak: false });
  });
  y += 48 + 18;

  // ---- Grafic simplu (coloane sau bare orizontale) ----
  const g = date.grafic;
  if (g && g.valori.length) {
    doc.font('bold').fontSize(10).fillColor(INCHIS).text(g.titlu, stanga, y);
    y += 16;
    const max = Math.max(...g.valori, 1);
    const eticheta = (v) => g.numar ? fmt.nr(v) : fmt.lei(v);
    if (g.tip === 'coloane') {
      const inaltime = 120;
      const lc = latime / g.valori.length;
      g.valori.forEach((v, i) => {
        const h = Math.max(1, (v / max) * (inaltime - 14));
        const x = stanga + i * lc + lc * 0.15;
        doc.rect(x, y + inaltime - h, lc * 0.7, h).fill(ACCENT);
        doc.font('normal').fontSize(6).fillColor('#6b7489');
        doc.text(taie(g.etichete[i], lc), stanga + i * lc, y + inaltime + 3, { width: lc, align: 'center', lineBreak: false });
      });
      doc.moveTo(stanga, y + inaltime).lineTo(stanga + latime, y + inaltime).lineWidth(0.5).strokeColor('#c4cad8').stroke();
      y += inaltime + 22;
    } else {
      const lEticheta = Math.min(200, latime * 0.32);
      const lBara = latime - lEticheta - 80;
      g.valori.forEach((v, i) => {
        doc.font('normal').fontSize(8).fillColor(INCHIS);
        doc.text(taie(g.etichete[i], lEticheta - 8), stanga, y + 2, { lineBreak: false });
        doc.rect(stanga + lEticheta, y + 1, Math.max(1, (v / max) * lBara), 10).fill(ACCENT);
        doc.font('normal').fontSize(7.5).fillColor('#6b7489')
          .text(eticheta(v), stanga + lEticheta + (v / max) * lBara + 6, y + 2, { lineBreak: false });
        y += 15;
      });
      y += 12;
    }
  }

  // ---- Tabelul ----
  const totalLatimi = raport.coloane.reduce((s, c) => s + c.latime, 0);
  const coloane = raport.coloane.map(c => ({ ...c, w: (c.latime / totalLatimi) * latime,
    align: ['lei', 'nr', 'procent'].includes(c.tip) ? 'right' : 'left' }));
  const hRand = 16;
  const randuri = raport.maxPdf ? date.randuri.slice(0, raport.maxPdf) : date.randuri;

  const antetTabel = () => {
    doc.rect(stanga, y, latime, hRand + 2).fill(ACCENT);
    let x = stanga;
    coloane.forEach(c => {
      doc.font('bold').fontSize(7.5).fillColor('#ffffff');
      doc.text(taie(c.titlu, c.w - 8), x + 4, y + 5, { width: c.w - 8, align: c.align, lineBreak: false });
      x += c.w;
    });
    y += hRand + 2;
  };

  if (y + hRand * 3 > jos()) { doc.addPage(); y = doc.page.margins.top; }
  antetTabel();
  randuri.forEach((r, k) => {
    if (y + hRand > jos()) { doc.addPage(); y = doc.page.margins.top; antetTabel(); }
    if (k % 2 === 1) doc.rect(stanga, y, latime, hRand).fill('#f2fbfb');
    let x = stanga;
    coloane.forEach(c => {
      doc.font('normal').fontSize(7.5).fillColor(INCHIS);
      doc.text(taie(text(c, r[c.cheie]), c.w - 8), x + 4, y + 4.5, { width: c.w - 8, align: c.align, lineBreak: false });
      x += c.w;
    });
    y += hRand;
  });
  if (!randuri.length) {
    doc.font('normal').fontSize(9).fillColor('#6b7489').text('Nu există date pentru filtrele alese.', stanga, y + 6);
  }
  if (raport.maxPdf && date.randuri.length > raport.maxPdf) {
    if (y + 30 > jos()) { doc.addPage(); y = doc.page.margins.top; }
    doc.font('normal').fontSize(8.5).fillColor('#b06a00').text(
      `PDF-ul conține primele ${fmt.nr(raport.maxPdf)} din ${fmt.nr(date.randuri.length)} de rânduri. ` +
      'Pentru lista completă folosește exportul CSV sau Excel.', stanga, y + 10, { width: latime });
  }

  // ---- Subsolul fiecărei pagini: „Pagina X din Y” ----
  const pagini = doc.bufferedPageRange();
  for (let i = 0; i < pagini.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;      // altfel textul din subsol ar crea o pagină nouă
    const yJos = doc.page.height - 28;
    doc.font('normal').fontSize(7.5).fillColor('#8b93a7');
    doc.text(`TECHGUARD · ${raport.titlu}`, stanga, yJos, { width: latime / 2, lineBreak: false });
    doc.text(`Pagina ${i + 1} din ${pagini.count}`, stanga + latime / 2, yJos, { width: latime / 2, align: 'right', lineBreak: false });
  }
  doc.end();
}

module.exports = { csv, xlsx, pdf };
