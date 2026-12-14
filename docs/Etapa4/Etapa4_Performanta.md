# TECHGUARD – Etapa 4: Performanță

**Ce cere etapa:** indecși în baza de date, optimizarea interogărilor, un test de încărcare (load test) și demonstrarea îmbunătățirilor.

**Ce am făcut, pe scurt:**
1. Am adăugat **date de volum** (150.000 de comenzi), ca problemele de performanță să devină vizibile.
2. Am măsurat **13 interogări reale** ale aplicației cu `EXPLAIN ANALYZE` și am rulat un **load test** cu 20 de utilizatori simultani → situația „ÎNAINTE”.
3. Am creat **24 de indecși** pe tabele (6 tipuri diferite) și un **view materializat** (cu încă 2 indecși proprii).
4. Am **rescris interogările** lente și am optimizat aplicația (cache, paginare, pool de conexiuni).
5. Am repetat măsurătorile → situația „DUPĂ”.

**Rezultatul principal:** prima pagină a magazinului servea **1 cerere/secundă** (9 secunde de așteptare) sub 20 de utilizatori simultani. După optimizare servește **193 cereri/secundă** (0,1 secunde).

---

## 1. Datele de volum (`database/04_date_volum.sql`)

Cu datele de test (37 de produse, 10 comenzi) orice interogare durează sub o milisecundă, deci un index nu are ce îmbunătăți. Un magazin real are însă istoric de ani de zile. Scriptul generează, în ~15 secunde:

| Tabel | Date de test | După datele de volum |
|---|---:|---:|
| `utilizatori` | 10 | 5.010 |
| `produse` | 37 | 50.037 (50.000 arhivate, `activ = FALSE`) |
| `comenzi` | 10 | 150.010 (ian. 2025 – dec. 2026) |
| `detalii_comanda` | 22 | 364.795 |
| `miscari_stoc` | 63 | 344.108 |
| `cereri_service` | 8 | 3.008 |

Baza de date are acum ~300 MB. Toate datele generate sunt marcate (`VOL-…`, `TG-V-…`, `…@volum.techguard.ro`) și pot fi șterse cu `04b_sterge_date_volum.sql`. Produsele arhivate nu apar în magazin, dar fac tabelul `produse` mare, ca la un magazin real. Comenzile sunt pe produsele reale, deci statisticile („cele mai vândute”, rapoartele) au sens.

> **Lecție de la generarea datelor:** `SELECT random()` pus într-un `LATERAL` care nu depinde de rândul curent este calculat **o singură dată** de PostgreSQL. Prima variantă a scriptului a pus toate cele 150.000 de comenzi în aceeași secundă. Valorile aleatoare se generează acum direct în `SELECT ... FROM generate_series(...)`.

## 2. Cum am măsurat

**a) La nivelul bazei de date: `database/06_teste_performanta.sql`.** Conține 15 interogări copiate din `app/routes/*.js`, rulate cu `EXPLAIN (ANALYZE, BUFFERS)`. Așa vedem **planul de execuție** (cum citește PostgreSQL tabelele) și **timpul real**. Rezultatele sunt salvate în:
- `database/rezultat_performanta_INAINTE.txt`
- `database/rezultat_performanta_DUPA.txt`

**b) La nivelul aplicației: load test cu `autocannon` (`app/tests/load_test.js`).** Scriptul se autentifică singur ca client și ca administrator. Apoi trimite cereri la 11 pagini timp de 10 secunde, cu **20 de utilizatori simultani**, și măsoară cererile pe secundă și latența. A fost rulat de trei ori:
- `inainte`: fără indecși, codul inițial
- `doar_indecsi`: cu indecși, codul inițial
- `dupa`: cu indecși și cu optimizările din aplicație

Așa se vede separat ce aduce fiecare tip de optimizare.

## 3. Indecșii creați (`database/05_indecsi.sql`)

PostgreSQL creează automat un index **doar** pentru `PRIMARY KEY` și `UNIQUE`. Pentru **cheile străine** și pentru coloanele din `WHERE` / `ORDER BY`, indecșii trebuie creați manual.

| Tip de index | Exemplu din proiect | De ce |
|---|---|---|
| **B-tree simplu** | `idx_produse_marca (id_marca)` | cheie străină: filtrare și verificarea la ștergere |
| **Compus** (mai multe coloane) | `idx_comenzi_client_data (id_utilizator, data_comanda DESC)` | „Comenzile mele”: filtrează după client **și** întoarce comenzile deja sortate după dată → nu mai e nevoie de sortare |
| **Pe expresie** | `idx_utilizatori_email_lower (LOWER(email))` | la login căutăm `WHERE LOWER(email) = …`. Indexul `UNIQUE` pe `email` **nu** poate fi folosit pentru `LOWER(email)` |
| **Parțial** | `idx_produse_activ_categorie … WHERE activ`, `idx_comenzi_anulate … WHERE status = 'anulata'` | indexează doar rândurile care contează: 36 de produse active din 50.000, 6% din comenzi. Indexul e mic și rapid |
| **Acoperitor** (`INCLUDE`) | `idx_detalii_produs (id_produs) INCLUDE (cantitate, id_comanda)` | suma vânzărilor se calculează **doar din index** (*Index Only Scan*), fără să mai citim tabelul |
| **GIN + trigrame** (`pg_trgm`) | `idx_produse_nume_trgm USING GIN (nume gin_trgm_ops)` | căutarea `ILIKE '%rtx%'`: un B-tree nu ajută când textul căutat e la mijloc. Trigramele împart textul în grupuri de 3 litere |

Lista completă cuprinde 24 de indecși pe 9 tabele, plus 2 pe view-ul materializat, în total ~59 MB. Fiecare are scris în script **ce interogare ajută**.

**View materializat `mv_vanzari_produse`.** Calculul „celor mai vândute produse” adună ~350.000 de rânduri, iar un index nu poate evita această agregare. View-ul materializat salvează rezultatul ca pe un tabel. Aplicația îl reîmprospătează cu `REFRESH MATERIALIZED VIEW CONCURRENTLY`, care nu blochează citirile:
- automat, la 5 minute;
- la 30 de secunde după o comandă nouă sau o anulare.

## 4. Rezultate SQL – înainte și după (`EXPLAIN ANALYZE`)

| Test | Interogare (pagina din aplicație) | Înainte | După | Ce s-a schimbat în plan |
|---|---|---:|---:|---|
| T1 | Login – utilizator după email | 2,79 ms | 0,10 ms | Seq Scan → Index Scan pe `LOWER(email)` |
| T2 | Căutare live „rtx” | 6,64 ms | 0,17 ms | Seq Scan 50.000 rânduri → index parțial pe produse active |
| T3 | Admin: căutare în toate produsele | 57,05 ms | 1,58 ms | Seq Scan → Bitmap Index Scan pe indecșii GIN trigram |
| T4 | Catalog: o categorie, cele mai noi | 6,06 ms | 0,09 ms | Seq Scan + Sort → Index Scan, deja sortat |
| T5 | Comenzile mele (istoric client) | 20,38 ms | 0,22 ms | Seq Scan 150.000 → Index Scan pe (client, dată) |
| T6 | Bara LIVE: comenzi din ultimele 7 zile | 18,02 ms | 2,92 ms | Seq Scan → Index Scan pe dată (citește doar ultima săptămână) |
| **T7** | **Activitate recentă (JOIN LATERAL)** | **606,25 ms** | **0,40 ms** | **subinterogarea rula pentru 141.059 de comenzi și se sorta tot → acum se citesc doar primele 10 din index** |
| T8 | Vânzările unui produs (JOIN cu comenzi) | 49,28 ms | 35,98 ms | indexul ajută puțin, încă se unesc ~10.000 de rânduri |
| **T8b** | **Aceeași informație, rescrisă cu `NOT EXISTS`** | 30,25 ms | **4,26 ms** | Hash Anti Join, doar din indecși (*Index Only Scan*) |
| T9 | Admin › Stocuri: istoricul unui produs | 25,26 ms | 0,54 ms | Seq Scan 344.000 + Sort → Index Scan |
| T10 | Admin › Comenzi „plasate” | 13,02 ms | 0,07 ms | Seq Scan → Index Scan pe (status, dată) |
| T11 | Cele mai vândute (agregare directă) | 491,76 ms | 567,51 ms | indecșii **nu** ajută: trebuie adunate toate vânzările |
| **T11b** | **Cele mai vândute, din view-ul materializat** | – | **0,09 ms** | se citesc 36 de rânduri gata calculate |
| T12 | Cererile de service ale unui client | 0,48 ms | 0,48 ms | tabelul are doar 3.008 rânduri: Seq Scan e deja rapid, indexul nu schimbă nimic |
| **T13** | **Ștergerea unei comenzi (verificare FK)** | **25,24 ms** | **0,49 ms** | **„Trigger for constraint miscari_stoc_id_comanda_fkey”: 21,4 ms → 0,09 ms** |

**Concluzii din tabel:**
- **Indexul nu e soluția universală.** T11 și T8 au rămas lente doar cu indecși. Au fost rezolvate prin **rescrierea interogării** (T8b) și printr-un **view materializat** (T11b).
- **Un index nu ajută la tabele mici** (T12). Planificatorul alege singur scanarea secvențială când e mai ieftină.
- **Cheile străine fără index sunt periculoase la ștergeri** (T13). La ștergerea unei comenzi, PostgreSQL caută în `miscari_stoc` mișcările care o folosesc. Fără index, face un Seq Scan pe 344.000 de rânduri **pentru fiecare comandă**. Ștergerea celor 150.000 de comenzi de volum a rulat **peste 10 minute** și a trebuit oprită (~50 de minute estimat). Cu index, durează sub o secundă.

### Exemplu de plan: T7 „Activitate recentă”

**ÎNAINTE (606 ms):** citește toate comenzile, rulează subinterogarea pentru fiecare, apoi sortează tot ca să păstreze doar 10.
```
Limit (actual time=582.334..582.356 rows=10)
  ->  Sort  Sort Key: c.data_comanda DESC   Sort Method: top-N heapsort
        ->  Nested Loop (rows=141059)
              ->  Seq Scan on comenzi c (rows=141059)   Filter: status <> 'anulata'
              ->  Limit -> Sort -> Index Scan using detalii_comanda_pkey (loops=141059)
```
**DUPĂ (0,4 ms):** indexul pe `data_comanda DESC` dă comenzile deja în ordine. Citirea se oprește după primele 10, iar subinterogarea rulează doar de 10 ori.
```
Limit (actual time=0.076..0.269 rows=10)
  ->  Nested Loop
        ->  Index Scan using idx_comenzi_data on comenzi c (rows=10)
        ->  Limit -> Sort -> Index Scan using detalii_comanda_pkey (loops=10)
```

## 5. Optimizări în aplicație

| Optimizare | Fișier | Efect |
|---|---|---|
| „Cele mai vândute” citite din **view-ul materializat**, reîmprospătat automat (5 min / după comenzi) | `routes/public.js`, `lib/performanta.js`, `lib/operatii.js` | prima pagină: 492 ms → 0,1 ms la interogarea principală |
| **Rescrierea** „vândut de N ori” cu `NOT EXISTS` + index parțial pe comenzile anulate | `routes/public.js` (`/api/stoc/:id`) | 57 → 578 cereri/s |
| **Cache în memorie** pentru meniul de categorii (5 min, golit automat la modificarea unei categorii) | `server.js`, `routes/admin.js` | o interogare în minus la **fiecare** pagină |
| **Paginare** (`LIMIT 25 OFFSET …`) pentru Comenzi, Utilizatori, Cereri service + paginare compactă `‹ 1 … 5 6 7 … 6.000 ›` | `routes/admin.js`, `views/admin/_paginare.ejs` | înainte, lista de comenzi încerca să afișeze 150.000 de rânduri |
| Condiții `WHERE` construite **doar pentru filtrele completate** (în loc de `($1 = '' OR status = $1)`, care împiedică folosirea indexului) | `routes/admin.js` (Comenzi, Stocuri, Service) | Comenzi „plasate”: 35 → 228 cereri/s |
| Statisticile panoului admin într-o singură funcție, refolosită de pagină și de API-ul LIVE | `routes/admin.js` | cod mai simplu, aceleași interogări indexate |
| Pool de conexiuni mărit la 20 | `db.js` | mai multe cereri servite în paralel |

**Bug găsit cu datele de volum.** Numărul comenzii se forma cu `LPAD(id, 5, '0')`. Pentru id-uri de peste 99.999, `LPAD` **taie** textul (357100 → `35710`), ceea ce ar fi produs numere de comandă duplicate. Acum se folosește `LPAD(id, GREATEST(5, LENGTH(id)), '0')`, în `lib/operatii.js`.

## 6. Load test – rezultate

20 de utilizatori simultani, 10 secunde pe pagină (`docs/Etapa4/load_test_*.md`):

| Pagina | Înainte | Doar indecși | **După** | Latență medie înainte → după |
|---|---:|---:|---:|---|
| Prima pagină | 1 cerere/s | 2 | **193** | 9.041 ms → 103 ms |
| Catalog: Componente PC | 32 | 203 | **259** | 622 ms → 76 ms |
| Căutare „rtx” (pagina) | 112 | 304 | **303** | 177 ms → 65 ms |
| Căutare live (API) | 468 | 1.209 | **1.973** | 42 ms → 10 ms |
| Pagina unui produs | 283 | 563 | **615** | 70 ms → 32 ms |
| Stoc live produs (API) | 57 | 85 | **578** | 346 ms → 34 ms |
| Bara LIVE (API) | 40 | 299 | **315** | 486 ms → 63 ms |
| Activitate recentă (API) | 33 | 1.224 | **1.700** | 598 ms → 11 ms |
| Client: Comenzile mele | 78 | 236 | **244** | 253 ms → 81 ms |
| Admin: Panou principal | 16 | 311 | **303** | 1.203 ms → 65 ms |
| Admin: Comenzi „plasate” | 24 | 35 | **228** | 801 ms → 87 ms |

Niciun test nu a avut erori.

![Cereri pe secundă](grafic_cereri_pe_secunda.png)
![Latența medie](grafic_latenta.png)

**Interpretare:**
- **Indecșii** au rezolvat majoritatea paginilor: activitate recentă de 37×, panoul admin de 19×.
- Prima pagină, stocul live și lista de comenzi admin s-au îmbunătățit abia după **optimizările din aplicație**: view materializat, interogare rescrisă, paginare.
- Măsurătorile au fost făcute pe mașina de test din cloud (2 nuclee). Pe laptop valorile absolute diferă, dar raportul înainte/după se păstrează.

## 7. Cum reproduci testele (și cum le arăți la susținere)

Dublu-click pe **`scripts\ruleaza_etapa4.bat`**. Scriptul face automat:
1. adaugă datele de volum (`04_date_volum.sql`);
2. șterge indecșii (`05b_sterge_indecsi.sql`) și rulează testele → `rezultat_performanta_INAINTE.txt`;
3. creează indecșii (`05_indecsi.sql`) și rulează din nou testele → `rezultat_performanta_DUPA.txt`.

Pentru load test, pornește site-ul (`scripts\porneste_site.bat`) și rulează `scripts\load_test.bat`.

**Demonstrație live în pgAdmin / psql (2 minute):**
```sql
-- 1. fără index
DROP INDEX IF EXISTS idx_comenzi_data;
EXPLAIN ANALYZE SELECT * FROM comenzi WHERE status <> 'anulata' ORDER BY data_comanda DESC LIMIT 10;
--    → Seq Scan on comenzi ... rows=141059, ~30–60 ms
-- 2. cu index
CREATE INDEX idx_comenzi_data ON comenzi (data_comanda DESC);
EXPLAIN ANALYZE SELECT * FROM comenzi WHERE status <> 'anulata' ORDER BY data_comanda DESC LIMIT 10;
--    → Index Scan using idx_comenzi_data ... rows=10, sub 0,1 ms
```
