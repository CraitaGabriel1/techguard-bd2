// =====================================================================
//  lib/performanta.js – optimizări la nivelul aplicației (Etapa 4)
//
//  1. CACHE ÎN MEMORIE – date care se schimbă rar (meniul de categorii)
//     se citesc din baza de date o dată și se păstrează câteva minute.
//     Când administratorul modifică o categorie, cache-ul se golește.
//
//  2. VIEW-UL MATERIALIZAT mv_vanzari_produse (creat în 05_indecsi.sql)
//     „Cele mai vândute produse” se citesc din view, care e reîmprospătat
//     automat la câteva minute cu REFRESH ... CONCURRENTLY (nu blochează
//     citirile). Dacă view-ul nu există încă, se folosește interogarea veche.
// =====================================================================
const db = require('../db');

// ---------------------------------------------------------------------
// 1. Cache simplu: cheie → { valoare, expiraLa }
// ---------------------------------------------------------------------
const memorie = new Map();

async function dinCache(cheie, secunde, calculeaza) {
  const intrare = memorie.get(cheie);
  if (intrare && intrare.expiraLa > Date.now()) return intrare.valoare;
  const valoare = await calculeaza();
  memorie.set(cheie, { valoare, expiraLa: Date.now() + secunde * 1000 });
  return valoare;
}

function golesteCache(cheie) {
  if (cheie) memorie.delete(cheie); else memorie.clear();
}

// ---------------------------------------------------------------------
// 2. View-ul materializat cu vânzările pe produs
// ---------------------------------------------------------------------
let mvExista = null;              // null = încă nu am verificat
let refreshInCurs = false;

async function areViewVanzari() {
  if (mvExista === null) {
    const { rows } = await db.query(`SELECT to_regclass('mv_vanzari_produse') IS NOT NULL AS exista`);
    mvExista = rows[0].exista;
  }
  return mvExista;
}

// Reîmprospătează view-ul (fără să blocheze citirile). Se apelează periodic
// din server.js și după schimbările importante (comandă nouă, anulare).
async function reimprospateazaVanzari() {
  if (refreshInCurs) return;
  refreshInCurs = true;
  try {
    // dacă baza de date nu e pornită, doar afișăm eroarea – serverul NU se oprește
    if (!(await areViewVanzari())) return;
    await db.query('REFRESH MATERIALIZED VIEW CONCURRENTLY mv_vanzari_produse');
  } catch (err) {
    console.error('Reîmprospătarea mv_vanzari_produse a eșuat:', err.message);
  } finally {
    refreshInCurs = false;
  }
}

// Programăm o reîmprospătare „în curând” (dacă se plasează 10 comenzi într-un
// minut, view-ul se reîmprospătează o singură dată, nu de 10 ori)
let programat = null;
function programeazaReimprospatare(secunde = 30) {
  if (programat) return;
  programat = setTimeout(() => { programat = null; reimprospateazaVanzari(); }, secunde * 1000);
  programat.unref();
}

module.exports = { dinCache, golesteCache, areViewVanzari, reimprospateazaVanzari, programeazaReimprospatare };
