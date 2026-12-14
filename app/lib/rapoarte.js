// =====================================================================
//  lib/rapoarte.js – DEFINIȚIILE RAPOARTELOR (Etapa 5)
//
//  Fiecare raport descrie, o singură dată:
//    • ce date citește (din VIEW-urile create în database/07_rapoarte.sql)
//    • ce coloane are și de ce tip sunt (text, lei, număr, dată...)
//    • ce cifre de sumar și ce grafic afișează
//  Același raport se poate apoi afișa pe pagină sau exporta în CSV, Excel
//  și PDF (lib/export.js) fără să rescriem interogarea.
//
//  doarAdmin: true  → rapoartele financiare (venituri) le vede doar
//                     Administratorul; Angajatul vede rapoartele operaționale.
// =====================================================================
const db = require('../db');

const STATUS_COMANDA = { plasata: 'Plasată', procesata: 'Procesată', expediata: 'Expediată', livrata: 'Livrată', anulata: 'Anulată' };
const STATUS_SERVICE = { inregistrata: 'Înregistrată', in_lucru: 'În lucru', finalizata: 'Finalizată', predata: 'Predată' };
const PLATA = { card: 'Card online', ramburs: 'Ramburs', transfer: 'Transfer bancar' };
const LUNI = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sep.', 'oct.', 'nov.', 'dec.'];

// ---------------------------------------------------------------------
// Formatare (aceeași în pagină, CSV, Excel și PDF)
// ---------------------------------------------------------------------
const fmt = {
  lei: (x) => Number(x || 0).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  nr: (x) => Number(x || 0).toLocaleString('ro-RO'),
  data: (d) => d ? new Date(d).toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
  dataOra: (d) => d ? new Date(d).toLocaleString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '',
  luna: (d) => { if (!d) return ''; const x = new Date(d); return `${LUNI[x.getMonth()]} ${x.getFullYear()}`; },
  procent: (x) => `${Number(x || 0).toLocaleString('ro-RO', { maximumFractionDigits: 1 })}%`,
};

// Valoarea unei celule ca text afișabil, după tipul coloanei
function text(col, valoare) {
  if (valoare === null || valoare === undefined) return '';
  switch (col.tip) {
    case 'lei': return fmt.lei(valoare);
    case 'nr': return fmt.nr(valoare);
    case 'data': return fmt.data(valoare);
    case 'dataOra': return fmt.dataOra(valoare);
    case 'luna': return fmt.luna(valoare);
    case 'procent': return fmt.procent(valoare);
    default: return col.etichete ? (col.etichete[valoare] || valoare) : String(valoare);
  }
}

// ---------------------------------------------------------------------
// Filtre: perioada (de_la / pana_la, inclusiv), status, categorie
// ---------------------------------------------------------------------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dataValida = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s));

// Perioada implicită: „luna” = luna curentă, „an” = ultimele 12 luni
function perioada(q, implicit) {
  const azi = new Date();
  const start = implicit === 'an'
    ? new Date(azi.getFullYear() - 1, azi.getMonth() + 1, 1)
    : new Date(azi.getFullYear(), azi.getMonth(), 1);
  const de_la = dataValida(q.de_la) ? q.de_la : iso(start);
  const pana_la = dataValida(q.pana_la) ? q.pana_la : iso(azi);
  return { de_la, pana_la, eticheta: `${fmt.data(de_la)} – ${fmt.data(pana_la)}` };
}

// ---------------------------------------------------------------------
// RAPOARTELE
// Fiecare funcție date(q) întoarce: { randuri, sumar, grafic?, perioada?, filtre? }
// ---------------------------------------------------------------------
const RAPOARTE = {
  'vanzari-lunare': {
    titlu: 'Vânzări lunare',
    descriere: 'Numărul de comenzi, clienții și venitul pe fiecare lună (comenzile anulate nu se iau în calcul).',
    icon: 'chart', doarAdmin: true, filtre: ['perioada'], perioadaImplicita: 'an', orientare: 'portrait',
    view: 'v_raport_vanzari_lunare',
    coloane: [
      { cheie: 'luna', titlu: 'Luna', tip: 'luna', latime: 16 },
      { cheie: 'nr_comenzi', titlu: 'Comenzi', tip: 'nr', latime: 12 },
      { cheie: 'nr_clienti', titlu: 'Clienți', tip: 'nr', latime: 12 },
      { cheie: 'venit_total', titlu: 'Venit total (lei)', tip: 'lei', latime: 20 },
      { cheie: 'valoare_medie_comanda', titlu: 'Valoare medie (lei)', tip: 'lei', latime: 18 },
      { cheie: 'venit_transport', titlu: 'Din care transport (lei)', tip: 'lei', latime: 20 },
    ],
    async date(q) {
      const p = perioada(q, this.perioadaImplicita);
      const { rows } = await db.query(`
        SELECT * FROM v_raport_vanzari_lunare
        WHERE luna >= date_trunc('month', $1::date) AND luna <= $2::date
        ORDER BY luna`, [p.de_la, p.pana_la]);
      const total = rows.reduce((s, r) => s + Number(r.venit_total), 0);
      const comenzi = rows.reduce((s, r) => s + Number(r.nr_comenzi), 0);
      return {
        randuri: rows, perioada: p,
        sumar: [
          { eticheta: 'Venit total', valoare: `${fmt.lei(total)} lei` },
          { eticheta: 'Comenzi', valoare: fmt.nr(comenzi) },
          { eticheta: 'Valoare medie / comandă', valoare: `${fmt.lei(comenzi ? total / comenzi : 0)} lei` },
          { eticheta: 'Luni în raport', valoare: fmt.nr(rows.length) },
        ],
        grafic: { titlu: 'Venit pe lună (lei)', etichete: rows.map(r => fmt.luna(r.luna)), valori: rows.map(r => Number(r.venit_total)), tip: 'coloane' },
      };
    },
  },

  'vanzari-categorii': {
    titlu: 'Vânzări pe categorii',
    descriere: 'Câte produse s-au vândut și ce venit a adus fiecare categorie principală în perioada aleasă.',
    icon: 'layers', doarAdmin: true, filtre: ['perioada'], perioadaImplicita: 'an', orientare: 'portrait',
    view: 'v_vanzari_detaliate',
    coloane: [
      { cheie: 'categorie', titlu: 'Categorie', tip: 'text', latime: 30 },
      { cheie: 'nr_comenzi', titlu: 'Comenzi', tip: 'nr', latime: 12 },
      { cheie: 'bucati', titlu: 'Bucăți vândute', tip: 'nr', latime: 14 },
      { cheie: 'valoare', titlu: 'Valoare (lei)', tip: 'lei', latime: 20 },
      { cheie: 'procent', titlu: '% din total', tip: 'procent', latime: 12 },
    ],
    async date(q) {
      const p = perioada(q, this.perioadaImplicita);
      // Funcție fereastră: SUM(...) OVER () = totalul general, pentru procent
      const { rows } = await db.query(`
        SELECT categorie,
               COUNT(DISTINCT id_comanda) AS nr_comenzi,
               SUM(cantitate)             AS bucati,
               SUM(valoare)               AS valoare,
               ROUND(100.0 * SUM(valoare) / NULLIF(SUM(SUM(valoare)) OVER (), 0), 1) AS procent
        FROM v_vanzari_detaliate
        WHERE data_comanda >= $1::date AND data_comanda < $2::date + 1
        GROUP BY categorie
        ORDER BY valoare DESC`, [p.de_la, p.pana_la]);
      const total = rows.reduce((s, r) => s + Number(r.valoare), 0);
      return {
        randuri: rows, perioada: p,
        sumar: [
          { eticheta: 'Valoare vândută', valoare: `${fmt.lei(total)} lei` },
          { eticheta: 'Bucăți vândute', valoare: fmt.nr(rows.reduce((s, r) => s + Number(r.bucati), 0)) },
          { eticheta: 'Categoria de top', valoare: rows[0] ? rows[0].categorie : '—' },
        ],
        grafic: { titlu: 'Valoare vândută pe categorie (lei)', etichete: rows.map(r => r.categorie), valori: rows.map(r => Number(r.valoare)), tip: 'bare' },
      };
    },
  },

  'top-produse': {
    titlu: 'Top produse vândute',
    descriere: 'Cele mai vândute 50 de produse din perioada aleasă, după valoare.',
    icon: 'trophy', doarAdmin: true, filtre: ['perioada'], perioadaImplicita: 'an', orientare: 'landscape',
    view: 'v_vanzari_detaliate',
    coloane: [
      { cheie: 'loc', titlu: '#', tip: 'nr', latime: 5 },
      { cheie: 'produs', titlu: 'Produs', tip: 'text', latime: 44 },
      { cheie: 'categorie', titlu: 'Categorie', tip: 'text', latime: 20 },
      { cheie: 'marca', titlu: 'Marcă', tip: 'text', latime: 12 },
      { cheie: 'bucati', titlu: 'Bucăți', tip: 'nr', latime: 10 },
      { cheie: 'pret_mediu', titlu: 'Preț mediu (lei)', tip: 'lei', latime: 15 },
      { cheie: 'valoare', titlu: 'Valoare (lei)', tip: 'lei', latime: 17 },
    ],
    async date(q) {
      const p = perioada(q, this.perioadaImplicita);
      // RANK() – funcție fereastră care dă locul în clasament
      const { rows } = await db.query(`
        SELECT RANK() OVER (ORDER BY SUM(valoare) DESC) AS loc,
               produs, categorie, marca,
               SUM(cantitate) AS bucati,
               ROUND(SUM(valoare) / SUM(cantitate), 2) AS pret_mediu,
               SUM(valoare) AS valoare
        FROM v_vanzari_detaliate
        WHERE data_comanda >= $1::date AND data_comanda < $2::date + 1
        GROUP BY id_produs, produs, categorie, marca
        ORDER BY valoare DESC
        LIMIT 50`, [p.de_la, p.pana_la]);
      const top10 = rows.slice(0, 10);
      return {
        randuri: rows, perioada: p,
        sumar: [
          { eticheta: 'Produsul nr. 1', valoare: rows[0] ? rows[0].produs : '—' },
          { eticheta: 'Valoare top 10', valoare: `${fmt.lei(top10.reduce((s, r) => s + Number(r.valoare), 0))} lei` },
          { eticheta: 'Produse în clasament', valoare: fmt.nr(rows.length) },
        ],
        grafic: { titlu: 'Top 10 produse după valoare (lei)', etichete: top10.map(r => r.produs), valori: top10.map(r => Number(r.valoare)), tip: 'bare' },
      };
    },
  },

  comenzi: {
    titlu: 'Comenzi',
    descriere: 'Lista comenzilor din perioada aleasă, cu clientul, plata, statusul și valoarea.',
    icon: 'receipt', filtre: ['perioada', 'status'], perioadaImplicita: 'luna', orientare: 'landscape',
    view: 'v_raport_comenzi', maxPdf: 1000,
    coloane: [
      { cheie: 'numar_comanda', titlu: 'Număr', tip: 'text', latime: 14 },
      { cheie: 'data_comanda', titlu: 'Data', tip: 'dataOra', latime: 15 },
      { cheie: 'client', titlu: 'Client', tip: 'text', latime: 18 },
      { cheie: 'oras', titlu: 'Oraș', tip: 'text', latime: 12 },
      { cheie: 'metoda_plata', titlu: 'Plată', tip: 'text', latime: 12, etichete: PLATA },
      { cheie: 'status', titlu: 'Status', tip: 'text', latime: 11, etichete: STATUS_COMANDA },
      { cheie: 'nr_produse', titlu: 'Produse', tip: 'nr', latime: 8 },
      { cheie: 'total', titlu: 'Total (lei)', tip: 'lei', latime: 13 },
    ],
    async date(q) {
      const p = perioada(q, this.perioadaImplicita);
      const params = [p.de_la, p.pana_la];
      let filtruStatus = '';
      if (STATUS_COMANDA[q.status]) { params.push(q.status); filtruStatus = 'AND status = $3'; }
      const { rows } = await db.query(`
        SELECT * FROM v_raport_comenzi
        WHERE data_comanda >= $1::date AND data_comanda < $2::date + 1 ${filtruStatus}
        ORDER BY data_comanda DESC`, params);
      const neanulate = rows.filter(r => r.status !== 'anulata');
      const pePlata = {};
      neanulate.forEach(r => { pePlata[r.metoda_plata] = (pePlata[r.metoda_plata] || 0) + 1; });
      return {
        randuri: rows, perioada: p,
        sumar: [
          { eticheta: 'Comenzi', valoare: fmt.nr(rows.length) },
          { eticheta: 'Valoare (fără anulate)', valoare: `${fmt.lei(neanulate.reduce((s, r) => s + Number(r.total), 0))} lei` },
          { eticheta: 'Anulate', valoare: fmt.nr(rows.length - neanulate.length) },
        ],
        grafic: { titlu: 'Comenzi (fără anulate) după metoda de plată', etichete: Object.keys(pePlata).map(k => PLATA[k]), valori: Object.values(pePlata), tip: 'bare', numar: true },
      };
    },
  },

  produse: {
    titlu: 'Produse',
    descriere: 'Catalogul activ: preț, stoc, valoarea stocului și totalul vânzărilor fiecărui produs.',
    icon: 'cube', filtre: ['categorie'], orientare: 'landscape',
    view: 'v_raport_produse',
    coloane: [
      { cheie: 'cod_produs', titlu: 'Cod', tip: 'text', latime: 12 },
      { cheie: 'produs', titlu: 'Produs', tip: 'text', latime: 40 },
      { cheie: 'categorie', titlu: 'Categorie', tip: 'text', latime: 18 },
      { cheie: 'marca', titlu: 'Marcă', tip: 'text', latime: 11 },
      { cheie: 'pret', titlu: 'Preț (lei)', tip: 'lei', latime: 12 },
      { cheie: 'stoc', titlu: 'Stoc', tip: 'nr', latime: 7 },
      { cheie: 'valoare_stoc', titlu: 'Valoare stoc (lei)', tip: 'lei', latime: 14 },
      { cheie: 'bucati_vandute', titlu: 'Vândute', tip: 'nr', latime: 9 },
    ],
    async date(q) {
      const params = [];
      let filtru = '';
      if (q.categorie) { params.push(q.categorie); filtru = 'AND categorie = $1'; }
      const { rows } = await db.query(`
        SELECT * FROM v_raport_produse WHERE activ ${filtru} ORDER BY categorie, produs`, params);
      const pe = {};
      rows.forEach(r => { pe[r.categorie] = (pe[r.categorie] || 0) + Number(r.valoare_stoc); });
      return {
        randuri: rows,
        sumar: [
          { eticheta: 'Produse active', valoare: fmt.nr(rows.length) },
          { eticheta: 'Bucăți în stoc', valoare: fmt.nr(rows.reduce((s, r) => s + Number(r.stoc), 0)) },
          { eticheta: 'Valoarea stocului', valoare: `${fmt.lei(rows.reduce((s, r) => s + Number(r.valoare_stoc), 0))} lei` },
        ],
        grafic: { titlu: 'Valoarea stocului pe categorie (lei)', etichete: Object.keys(pe), valori: Object.values(pe), tip: 'bare' },
      };
    },
  },

  stocuri: {
    titlu: 'Stocuri',
    descriere: 'Situația stocului pentru fiecare produs activ: epuizat / stoc redus / în stoc, plus intrările și ieșirile din ultimele 30 de zile.',
    icon: 'bars', filtre: ['situatie'], orientare: 'landscape',
    view: 'v_raport_stocuri',
    coloane: [
      { cheie: 'cod_produs', titlu: 'Cod', tip: 'text', latime: 12 },
      { cheie: 'produs', titlu: 'Produs', tip: 'text', latime: 40 },
      { cheie: 'categorie', titlu: 'Categorie', tip: 'text', latime: 18 },
      { cheie: 'situatie', titlu: 'Situație', tip: 'text', latime: 11 },
      { cheie: 'stoc', titlu: 'Stoc', tip: 'nr', latime: 7 },
      { cheie: 'intrari_30_zile', titlu: 'Intrări 30 z', tip: 'nr', latime: 10 },
      { cheie: 'iesiri_30_zile', titlu: 'Ieșiri 30 z', tip: 'nr', latime: 10 },
      { cheie: 'valoare_stoc', titlu: 'Valoare (lei)', tip: 'lei', latime: 14 },
    ],
    async date(q) {
      const params = [];
      let filtru = '';
      if (['Epuizat', 'Stoc redus', 'În stoc'].includes(q.situatie)) { params.push(q.situatie); filtru = 'WHERE situatie = $1'; }
      const { rows } = await db.query(`SELECT * FROM v_raport_stocuri ${filtru} ORDER BY stoc, produs`, params);
      const nr = (s) => rows.filter(r => r.situatie === s).length;
      return {
        randuri: rows,
        sumar: [
          { eticheta: 'Epuizate', valoare: fmt.nr(nr('Epuizat')) },
          { eticheta: 'Stoc redus (≤ 5)', valoare: fmt.nr(nr('Stoc redus')) },
          { eticheta: 'În stoc', valoare: fmt.nr(nr('În stoc')) },
          { eticheta: 'Valoarea stocului', valoare: `${fmt.lei(rows.reduce((s, r) => s + Number(r.valoare_stoc), 0))} lei` },
        ],
        grafic: { titlu: 'Ieșiri din stoc în ultimele 30 de zile – primele 10 produse (buc.)',
          etichete: [...rows].sort((a, b) => b.iesiri_30_zile - a.iesiri_30_zile).slice(0, 10).map(r => r.produs),
          valori: [...rows].sort((a, b) => b.iesiri_30_zile - a.iesiri_30_zile).slice(0, 10).map(r => Number(r.iesiri_30_zile)),
          tip: 'bare', numar: true },
      };
    },
  },

  service: {
    titlu: 'Cereri de service',
    descriere: 'Cererile de service din perioada aleasă: serviciul, tehnicianul, statusul, costul și durata reparației.',
    icon: 'wrench', filtre: ['perioada', 'status_service'], perioadaImplicita: 'an', orientare: 'landscape',
    view: 'v_raport_service', maxPdf: 1000,
    coloane: [
      { cheie: 'numar_cerere', titlu: 'Număr', tip: 'text', latime: 13 },
      { cheie: 'data_cerere', titlu: 'Data', tip: 'data', latime: 10 },
      { cheie: 'client', titlu: 'Client', tip: 'text', latime: 16 },
      { cheie: 'serviciu', titlu: 'Serviciu', tip: 'text', latime: 24 },
      { cheie: 'dispozitiv', titlu: 'Dispozitiv', tip: 'text', latime: 15 },
      { cheie: 'tehnician', titlu: 'Tehnician', tip: 'text', latime: 14 },
      { cheie: 'status', titlu: 'Status', tip: 'text', latime: 11, etichete: STATUS_SERVICE },
      { cheie: 'zile_rezolvare', titlu: 'Zile', tip: 'nr', latime: 6 },
      { cheie: 'cost_final', titlu: 'Cost final (lei)', tip: 'lei', latime: 13 },
    ],
    async date(q) {
      const p = perioada(q, this.perioadaImplicita);
      const params = [p.de_la, p.pana_la];
      let filtru = '';
      if (STATUS_SERVICE[q.status]) { params.push(q.status); filtru = 'AND status = $3'; }
      const { rows } = await db.query(`
        SELECT * FROM v_raport_service
        WHERE data_cerere >= $1::date AND data_cerere < $2::date + 1 ${filtru}
        ORDER BY data_cerere DESC`, params);
      const rezolvate = rows.filter(r => r.zile_rezolvare !== null);
      const pe = {};
      rows.forEach(r => { pe[r.serviciu] = (pe[r.serviciu] || 0) + 1; });
      return {
        randuri: rows, perioada: p,
        sumar: [
          { eticheta: 'Cereri', valoare: fmt.nr(rows.length) },
          { eticheta: 'Încasări (cost final)', valoare: `${fmt.lei(rows.reduce((s, r) => s + Number(r.cost_final || 0), 0))} lei` },
          { eticheta: 'Durata medie', valoare: rezolvate.length
              ? `${(rezolvate.reduce((s, r) => s + r.zile_rezolvare, 0) / rezolvate.length).toLocaleString('ro-RO', { maximumFractionDigits: 1 })} zile` : '—' },
        ],
        grafic: { titlu: 'Cereri pe tip de serviciu', etichete: Object.keys(pe), valori: Object.values(pe), tip: 'bare', numar: true },
      };
    },
  },
};

// Rapoartele vizibile pentru un rol
function disponibile(rol) {
  return Object.entries(RAPOARTE)
    .filter(([, r]) => !r.doarAdmin || rol === 'Administrator')
    .map(([id, r]) => ({ id, ...r }));
}

module.exports = { RAPOARTE, disponibile, text, fmt, STATUS_COMANDA, STATUS_SERVICE };
