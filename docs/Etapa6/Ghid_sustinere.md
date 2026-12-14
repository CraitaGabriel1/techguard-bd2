# TECHGUARD – Etapa 6: Ghid pentru susținere

**Materiale:**
- `TECHGUARD_Prezentare.pptx` – 14 slide-uri, ~12 minute. Notele vorbitorului sunt scrise sub fiecare slide.
- acest ghid: pregătirea, scenariul demonstrației și întrebări probabile cu răspunsuri.

---

## 1. Pregătirea (cu 15 minute înainte)

1. Pornește PostgreSQL: `scripts\porneste_baza_de_date.bat`.
2. Dacă baza de date nu are încă datele de volum și indecșii: `scripts\ruleaza_etapa4.bat` (~1–2 min), apoi `scripts\ruleaza_etapa5.bat`.
3. Pornește site-ul: `scripts\porneste_site.bat` → http://localhost:3000
4. Deschide **două ferestre de browser**:
   - fereastra A, normală: client `mihai.ionescu@gmail.com`;
   - fereastra B, *InPrivate / Incognito*: admin `admin@techguard.ro` pe `/admin`.
   - Parola pentru toate conturile: `Parola123!`
5. Deschide pgAdmin (sau psql) pe baza `techguard`.
6. Deschide prezentarea și ține `docs/` la îndemână.

## 2. Scenariul demonstrației (~6 minute)

| # | Ce faci | Ce spui | Etapa |
|---|---|---|---|
| 1 | Fereastra A: prima pagină → caută „rtx” în bara de sus | „Sugestiile vin din `/api/cautare`: un SELECT cu ILIKE, accelerat de un index GIN cu trigrame.” | 2, 4 |
| 2 | Deschide un produs → Adaugă în coș → Coș → Finalizează comanda | „Comanda e o singură tranzacție: FOR UPDATE pe stoc, INSERT comenzi și detalii, UPDATE stoc, mișcare de stoc, golirea coșului.” | 2 |
| 3 | Fereastra B (admin): comanda apare singură în „Ultimele comenzi”, cu animație | „Panoul citește `/admin/api/live` la 5 secunde, date reale din BD.” | 2 |
| 4 | Admin › Stocuri → mișcarea „ieșire” cu numărul comenzii | „Stocul nu se modifică direct: fiecare schimbare lasă un rând în `miscari_stoc`.” | 1, 2 |
| 5 | Admin › Comenzi → schimbă statusul în „Anulată” → stocul revine | „La anulare, produsele revin în stoc printr-o mișcare de tip retur, tot într-o tranzacție.” | 2 |
| 6 | Admin › Rapoarte › Vânzări lunare → „Anul acesta” → descarcă PDF și Excel | „Raportul citește din view-ul `v_raport_vanzari_lunare`. În Excel valorile sunt numere reale.” | 5 |
| 7 | Logout → login ca angajat `andrei.popa@techguard.ro` → `/admin/utilizatori` și `/admin/rapoarte/vanzari-lunare` | „403 – permisiunile se verifică pe server, nu doar prin ascunderea meniului.” | 3 |
| 8 | pgAdmin: rulează blocul de mai jos | „Fără index: Seq Scan pe 150.000 de rânduri. Cu index: doar 10 rânduri citite.” | 4 |

```sql
DROP INDEX IF EXISTS idx_comenzi_data;
EXPLAIN ANALYZE SELECT * FROM comenzi WHERE status <> 'anulata' ORDER BY data_comanda DESC LIMIT 10;
CREATE INDEX idx_comenzi_data ON comenzi (data_comanda DESC);
EXPLAIN ANALYZE SELECT * FROM comenzi WHERE status <> 'anulata' ORDER BY data_comanda DESC LIMIT 10;
```

## 3. Întrebări probabile și răspunsuri

### Baza de date (Etapa 1)
**De ce 13 tabele, nu 6?**
Cerința e minimum 6. Domeniul are nevoie de mai multe ca să fie corect normalizat:
- coșul și comanda au relații N:M cu produsele, deci au nevoie de tabele de legătură;
- istoricul stocului și al reparațiilor sunt entități separate.

**Ce formă normală?**
3FN:
- fiecare câmp e atomic;
- fiecare câmp depinde de toată cheia (în tabelele cu cheie compusă, `cantitate` depinde de perechea comandă–produs);
- nu există dependențe tranzitive (numele categoriei stă în `categorii`, nu în `produse`).

Excepție controlată: `detalii_comanda.pret_unitar` copiază prețul. Este intenționat, ca să se păstreze **prețul de la momentul cumpărării**, chiar dacă prețul produsului se schimbă ulterior.

**De ce `comenzi.total` e salvat, dacă se poate calcula?**
E o denormalizare voită: totalul unei comenzi e un document financiar și nu trebuie să se schimbe. În plus, rapoartele și listele îl citesc direct, fără să adune detaliile de fiecare dată.

**Ce face `ON DELETE RESTRICT` vs `CASCADE` vs `SET NULL`?**
- `RESTRICT` – nu poți șterge o marcă ce are produse;
- `CASCADE` – ștergerea unui coș șterge și produsele din el;
- `SET NULL` – dacă se șterge angajatul, cererea de service rămâne, fără tehnician.

**De ce JSONB pentru specificații?**
Fiecare categorie are alte câmpuri: un procesor are socket, un monitor are diagonală. Un tabel cu toate coloanele posibile ar fi aproape gol. JSONB e flexibil și se poate interoga: `specificatii->>'socket'`.

### CRUD și tranzacții (Etapa 2)
**Ce se întâmplă dacă doi clienți cumpără simultan ultima bucată?**
`SELECT ... FOR UPDATE` blochează rândul produsului până la COMMIT:
1. al doilea client așteaptă;
2. apoi vede stocul 0;
3. primește „Stoc insuficient”, cu ROLLBACK.

În plus, `CHECK (stoc >= 0)` e o a doua plasă de siguranță.

**De ce nu ștergi un produs care are comenzi?**
Cheia străină din `detalii_comanda` nu permite (RESTRICT), iar istoricul comenzilor trebuie păstrat. Aplicația prinde eroarea `23503` și **dezactivează** produsul (`activ = FALSE`).

### Autentificare (Etapa 3)
**Cum sunt salvate parolele?**
Cu bcrypt (`hash(parola, 10)`). E un algoritm unidirecțional, cu *salt* aleator, deci aceeași parolă dă hash-uri diferite. La login se compară cu `bcrypt.compare`.

**Cum împiedici un client să-și dea singur rol de admin?**
La înregistrare, rolul e fixat în SQL (`WHERE nume_rol = 'Client'`), nu vine din formular. Doar administratorul poate schimba roluri, iar ruta respectivă e protejată de `necesitaRol('Administrator')`.

**Ce e SQL Injection și cum te protejezi?**
Atacatorul introduce cod SQL într-un câmp, ex. `' OR 1=1 --`. Toate interogările folosesc parametri `$1`: valoarea se trimite separat de textul SQL și nu poate deveni cod.

### Performanță (Etapa 4)
**De ce nu pui index pe toate coloanele?**
Fiecare index:
- ocupă spațiu (aici, 59 MB în total);
- încetinește INSERT/UPDATE, pentru că trebuie actualizat și el.

Am pus indecși doar unde o interogare reală îi folosește. Fiecare e justificat în `05_indecsi.sql`.

**Ce e un index parțial?**
Un index doar pe rândurile care respectă un `WHERE`. Exemplu: `idx_comenzi_anulate` conține doar cele ~9.000 de comenzi anulate din 150.000. E mic și rapid.

**De ce `LOWER(email)` are nevoie de index separat?**
Indexul pe `email` sortează valorile originale. Pentru `WHERE LOWER(email) = ...`, PostgreSQL ar trebui să calculeze `LOWER` pe fiecare rând. Indexul pe expresie stochează direct rezultatul lui `LOWER(email)`.

**Ce e un view materializat și când se actualizează?**
Un view al cărui rezultat e salvat pe disc, ca un tabel. `mv_vanzari_produse` se reîmprospătează automat:
- la 5 minute;
- la 30 de secunde după o comandă sau o anulare.

Se folosește `REFRESH ... CONCURRENTLY`, care nu blochează citirile; pentru asta are nevoie de un index UNIC.

Compromisul: „cele mai vândute” pot întârzia câteva minute, ceea ce e acceptabil pentru prima pagină.

**Cum ai făcut load test-ul?**
Cu `autocannon` (`app/tests/load_test.js`): 20 de conexiuni simultane, 10 secunde pe pagină, 11 pagini, inclusiv pagini cu login (scriptul se autentifică singur). Am făcut 3 rulări:
- înainte;
- doar cu indecși;
- cu indecși + optimizări în cod.

**De ce prima pagină avea 1 cerere/s?**
Interogarea „cele mai vândute” aduna 365.000 de rânduri (~500 ms). Cu 20 de utilizatori simultani, cererile stăteau la coadă după pool-ul de 10 conexiuni → ~9 s fiecare.

### Rapoarte (Etapa 5)
**De ce view-uri pentru rapoarte?**
Logica (JOIN-uri, agregări) stă în baza de date, o singură dată, și poate fi folosită și din pgAdmin. Aplicația adaugă doar filtrele.

**Ce e `RANK() OVER (...)`?**
O funcție fereastră: dă locul în clasament fără să grupeze rândurile într-unul singur. `SUM(SUM(valoare)) OVER ()` dă totalul general pe fiecare rând, pentru calculul procentului.

**De ce CSV-ul are `;`?**
Excel în limba română folosește virgula ca separator zecimal, deci separatorul de coloane trebuie să fie `;`. BOM-ul UTF-8 face ca diacriticele să apară corect.

## 4. Unde găsești fiecare cerință

| Etapă | Cod | Bază de date | Documentație |
|---|---|---|---|
| 0 – Tema | – | – | `docs/Etapa0/TECHGUARD_Etapa0_Tema.pdf` |
| 1 – Modelare | – | `01_schema.sql`, `02_date_test.sql`, `03_verificare.sql` | `docs/Etapa1/` (ERD, normalizare, PDF) |
| 2 – CRUD | `app/routes/*.js`, `app/lib/operatii.js` | – | `docs/Etapa2/Etapa2_CRUD.md` |
| 3 – Autentificare | `app/routes/auth.js`, `app/middleware/auth.js` | `roluri`, `utilizatori` | `docs/Etapa3/Etapa3_Autentificare.md` |
| 4 – Performanță | `app/lib/performanta.js`, `app/tests/load_test.js` | `04_date_volum.sql`, `05_indecsi.sql`, `06_teste_performanta.sql` | `docs/Etapa4/Etapa4_Performanta.md` |
| 5 – Rapoarte | `app/lib/rapoarte.js`, `app/lib/export.js`, `app/routes/rapoarte.js` | `07_rapoarte.sql` | `docs/Etapa5/Etapa5_Rapoarte.md` |
| 6 – Susținere | – | – | `docs/Etapa6/` (prezentare + acest ghid) |
