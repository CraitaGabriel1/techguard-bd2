// =====================================================================
//  tests/load_test.js – TEST DE ÎNCĂRCARE (Load Test) – Etapa 4
//
//  Simulează mulți utilizatori care accesează site-ul ÎN ACELAȘI TIMP
//  (pachetul „autocannon”) și măsoară, pentru fiecare pagină:
//    • cereri/secundă  – câte cereri reușește serverul să servească
//    • latența medie și p97,5 – în cât timp primește un utilizator răspunsul
//      (p97,5 = 97,5% dintre cereri au fost mai rapide decât această valoare)
//
//  Pornire (cu site-ul deja pornit pe http://localhost:3000):
//      cd app
//      node tests/load_test.js inainte      ← înainte de 05_indecsi.sql
//      node tests/load_test.js dupa         ← după indecși și optimizări
//  Rezultatul se salvează în docs/Etapa4/load_test_<eticheta>.json și .md
// =====================================================================
const autocannon = require('autocannon');
const fs = require('fs');
const path = require('path');

const URL = process.env.URL || 'http://localhost:3000';
const DURATA = Number(process.env.DURATA) || 10;      // secunde per scenariu
const CONEXIUNI = Number(process.env.CONEXIUNI) || 20; // utilizatori simultani
const eticheta = process.argv[2] || 'test';

// Conturile folosite (din datele de test / datele de volum)
const CLIENT = { email: 'client2500@volum.techguard.ro', parola: 'Parola123!' };
const ADMIN  = { email: 'admin@techguard.ro', parola: 'Parola123!' };

// Se autentifică și întoarce cookie-ul de sesiune
async function login(cont) {
  const r = await fetch(`${URL}/login`, {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(cont).toString(),
  });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  if (!cookie || r.status !== 302) throw new Error(`Autentificarea a eșuat pentru ${cont.email}`);
  return cookie;
}

function ruleaza(scenariu) {
  return new Promise((resolve, reject) => {
    autocannon({
      url: URL + scenariu.cale,
      connections: CONEXIUNI,
      duration: DURATA,
      timeout: 30,                       // secunde până când o cerere e considerată eșuată
      headers: scenariu.cookie ? { cookie: scenariu.cookie } : {},
    }, (err, rez) => err ? reject(err) : resolve(rez));
  });
}

(async () => {
  const cookieClient = await login(CLIENT);
  const cookieAdmin  = await login(ADMIN);

  const scenarii = [
    { nume: 'Prima pagină',                   cale: '/' },
    { nume: 'Catalog: Componente PC',         cale: '/categorie/componente-pc' },
    { nume: 'Căutare „rtx” (pagina)',         cale: '/produse?q=rtx' },
    { nume: 'Căutare live (API)',             cale: '/api/cautare?q=rtx' },
    { nume: 'Pagina unui produs',             cale: '/produs/30' },
    { nume: 'Stoc live produs (API)',         cale: '/api/stoc/30' },
    { nume: 'Bara LIVE (API)',                cale: '/api/live' },
    { nume: 'Activitate recentă (API)',       cale: '/api/activitate' },
    { nume: 'Client: Comenzile mele',         cale: '/cont/comenzi', cookie: cookieClient },
    { nume: 'Admin: Panou principal',         cale: '/admin', cookie: cookieAdmin },
    { nume: 'Admin: Comenzi „plasate”',       cale: '/admin/comenzi?status=plasata', cookie: cookieAdmin },
  ];

  console.log(`\nTEST DE ÎNCĂRCARE „${eticheta}” – ${CONEXIUNI} utilizatori simultani, ${DURATA} s / scenariu\n`);
  const rezultate = [];
  for (const s of scenarii) {
    process.stdout.write(`  ${s.nume.padEnd(32)} ... `);
    const r = await ruleaza(s);
    const linie = {
      scenariu: s.nume, cale: s.cale,
      cereri_pe_secunda: Math.round(r.requests.average),
      latenta_medie_ms: Math.round(r.latency.average * 10) / 10,
      latenta_p97_ms: r.latency.p97_5,
      total_cereri: r.requests.total,
      erori: r.errors + r.timeouts + (r.non2xx || 0),
    };
    rezultate.push(linie);
    console.log(`${String(linie.cereri_pe_secunda).padStart(6)} cereri/s · medie ${linie.latenta_medie_ms} ms · erori ${linie.erori}`);
  }

  // Salvăm rezultatele (JSON pentru comparație + tabel Markdown pentru documentație)
  const folder = path.join(__dirname, '..', '..', 'docs', 'Etapa4');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `load_test_${eticheta}.json`), JSON.stringify({
    eticheta, data: new Date().toISOString(), conexiuni: CONEXIUNI, durata_s: DURATA, rezultate }, null, 2));
  const md = [
    `# Load test „${eticheta}” – ${new Date().toLocaleString('ro-RO')}`,
    `${CONEXIUNI} utilizatori simultani, ${DURATA} secunde pentru fiecare pagină.`, '',
    '| Pagina | Cereri/s | Latență medie (ms) | Latență p97,5 (ms) | Erori |',
    '|---|---:|---:|---:|---:|',
    ...rezultate.map(r => `| ${r.scenariu} | ${r.cereri_pe_secunda} | ${r.latenta_medie_ms} | ${r.latenta_p97_ms} | ${r.erori} |`),
  ].join('\n');
  fs.writeFileSync(path.join(folder, `load_test_${eticheta}.md`), md + '\n');
  console.log(`\nRezultate salvate în docs/Etapa4/load_test_${eticheta}.md\n`);
})().catch((e) => { console.error('EROARE:', e.message); process.exit(1); });
