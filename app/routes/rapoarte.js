// =====================================================================
//  routes/rapoarte.js – Admin › Rapoarte (Etapa 5)
//    GET /admin/rapoarte                    → lista rapoartelor
//    GET /admin/rapoarte/:id                → previzualizare (filtre, sumar, grafic, tabel)
//    GET /admin/rapoarte/:id/export/:format → descărcare CSV / XLSX / PDF
//  Accesul: Angajat + Administrator (verificat în routes/admin.js);
//  rapoartele financiare (doarAdmin) – doar Administrator.
// =====================================================================
const express = require('express');
const db = require('../db');
const { RAPOARTE, disponibile, text, STATUS_COMANDA, STATUS_SERVICE } = require('../lib/rapoarte');
const exporta = require('../lib/export');

const router = express.Router();
const PREVIZUALIZARE = 100;    // câte rânduri se arată pe pagină (exportul le conține pe toate)

// Găsește raportul și verifică dacă rolul are voie să-l vadă
function raportCerut(req, res) {
  const raport = RAPOARTE[req.params.id];
  if (!raport) {
    res.status(404).render('eroare', { titlu: 'Raport inexistent', mesaj: 'Raportul căutat nu există.' });
    return null;
  }
  if (raport.doarAdmin && req.session.user.rol !== 'Administrator') {
    res.status(403).render('eroare', { titlu: 'Acces interzis', mesaj: 'Rapoartele financiare sunt disponibile doar pentru Administrator.' });
    return null;
  }
  return raport;
}

// Textul filtrelor alese (apare în PDF/Excel sub titlu)
function filtreText(raport, q) {
  const parti = [];
  if (q.status && STATUS_COMANDA[q.status] && raport.filtre.includes('status')) parti.push(`Status: ${STATUS_COMANDA[q.status]}`);
  if (q.status && STATUS_SERVICE[q.status] && raport.filtre.includes('status_service')) parti.push(`Status: ${STATUS_SERVICE[q.status]}`);
  if (q.categorie && raport.filtre.includes('categorie')) parti.push(`Categorie: ${q.categorie}`);
  if (q.situatie && raport.filtre.includes('situatie')) parti.push(`Situație: ${q.situatie}`);
  return parti.length ? parti.join(' · ') : null;
}

// ---- Lista rapoartelor ------------------------------------------------
router.get('/', (req, res) => {
  res.render('admin/rapoarte', { titlu: 'Rapoarte', rapoarte: disponibile(req.session.user.rol) });
});

// ---- Previzualizare ---------------------------------------------------
router.get('/:id', async (req, res, next) => {
  try {
    const raport = raportCerut(req, res);
    if (!raport) return;
    const inceput = Date.now();
    const date = await raport.date.call(raport, req.query);
    const durata = Date.now() - inceput;
    const categorii = raport.filtre.includes('categorie')
      ? (await db.query('SELECT nume FROM categorii WHERE id_parinte IS NULL ORDER BY id_categorie')).rows.map(r => r.nume) : [];
    res.render('admin/raport', {
      titlu: `Raport: ${raport.titlu}`, id: req.params.id, raport, date, durata, categorii,
      randuri: date.randuri.slice(0, PREVIZUALIZARE), PREVIZUALIZARE, text,
      f: req.query, query: new URLSearchParams(req.query).toString(),
      rapoarte: disponibile(req.session.user.rol),
    });
  } catch (err) { next(err); }
});

// ---- Export -----------------------------------------------------------
router.get('/:id/export/:format', async (req, res, next) => {
  try {
    const raport = raportCerut(req, res);
    if (!raport) return;
    const date = await raport.date.call(raport, req.query);
    date.filtreText = filtreText(raport, req.query);
    const user = req.session.user;
    switch (req.params.format) {
      case 'csv':  return exporta.csv(res, req.params.id, raport, date, user);
      case 'xlsx': return await exporta.xlsx(res, req.params.id, raport, date, user);
      case 'pdf':  return exporta.pdf(res, req.params.id, raport, date, user);
      default: res.status(400).render('eroare', { titlu: 'Format necunoscut', mesaj: 'Formatele disponibile: CSV, Excel, PDF.' });
    }
  } catch (err) { next(err); }
});

module.exports = router;
