# TECHGUARD – Etapa 5: Rapoarte

**Ce cere etapa:** generarea de rapoarte în format PDF, CSV sau Excel despre produse, comenzi, vânzări și stocuri.

**Ce am făcut:**
- **7 rapoarte**, fiecare exportabil în **toate cele 3 formate**: PDF, Excel (.xlsx) și CSV.
- Pagina **Admin › Rapoarte** are pentru fiecare raport: filtre, cifre de sumar, grafic și previzualizarea datelor.
- Datele vin din **6 view-uri SQL** (`database/07_rapoarte.sql`).

![Rapoarte](../screenshots/11_admin_rapoarte.jpg)

## 1. Rapoartele

| Raport | Ce conține | Filtre | Cine îl vede | View SQL |
|---|---|---|---|---|
| **Vânzări lunare** | comenzi, clienți, venit total, valoare medie și transport pe fiecare lună + grafic | perioadă | Administrator | `v_raport_vanzari_lunare` |
| **Vânzări pe categorii** | bucăți, comenzi, valoare și % din total pe categoria principală + grafic | perioadă | Administrator | `v_vanzari_detaliate` |
| **Top produse vândute** | clasamentul primelor 50 de produse după valoare (`RANK()`) + grafic top 10 | perioadă | Administrator | `v_vanzari_detaliate` |
| **Comenzi** | o linie pe comandă: client, oraș, plată, status, nr. produse, total | perioadă, status | Angajat, Administrator | `v_raport_comenzi` |
| **Produse** | catalogul activ: preț, stoc, valoarea stocului, bucăți vândute | categorie | Angajat, Administrator | `v_raport_produse` |
| **Stocuri** | situația stocului (epuizat / stoc redus / în stoc), intrări și ieșiri din ultimele 30 de zile | situație | Angajat, Administrator | `v_raport_stocuri` |
| **Cereri de service** | serviciu, dispozitiv, tehnician, status, cost final, zile de rezolvare | perioadă, status | Angajat, Administrator | `v_raport_service` |

Rapoartele **financiare** (venituri) sunt doar pentru Administrator. Este a treia diferență de permisiuni dintre roluri, pe lângă cele din Etapa 3. Un Angajat care deschide direct adresa primește 403.

## 2. Partea de bază de date – view-uri (`database/07_rapoarte.sql`)

Un **VIEW** este o interogare salvată în baza de date, care se folosește ca un tabel:
```sql
SELECT * FROM v_raport_vanzari_lunare ORDER BY luna DESC LIMIT 6;
```
De ce view-uri:
- logica raportului (JOIN-uri, GROUP BY, calcule) e scrisă **o singură dată**, în baza de date;
- aplicația adaugă doar filtrele (`WHERE data_comanda BETWEEN …`) și sortarea;
- rapoartele se pot rula și direct din pgAdmin, fără aplicație.

Elemente SQL folosite în rapoarte:

| Element | Unde | Exemplu |
|---|---|---|
| `GROUP BY` + agregări (`SUM`, `COUNT(DISTINCT)`, `AVG`) | vânzări lunare, pe categorii | `COUNT(DISTINCT co.id_utilizator) AS nr_clienti` |
| `date_trunc('month', …)` | vânzări lunare | gruparea pe lună |
| **Funcții fereastră** | top produse, procente | `RANK() OVER (ORDER BY SUM(valoare) DESC)`, `SUM(SUM(valoare)) OVER ()` pentru % din total |
| `LEFT JOIN LATERAL` | produse, stocuri | vânzările / mișcările fiecărui produs |
| `FILTER (WHERE …)` | stocuri | intrările și ieșirile din ultimele 30 de zile, într-o singură trecere |
| `NOT EXISTS` | produse | vânzările fără comenzile anulate (folosește indexul parțial `idx_comenzi_anulate` din Etapa 4) |
| Relația recursivă `categorii.id_parinte` | categorii | `COALESCE(cp.nume, c.nume)` = categoria principală |
| `CASE` | stocuri | `'Epuizat' / 'Stoc redus' / 'În stoc'` |

Datorită indecșilor din Etapa 4, rapoartele pe 150.000 de comenzi se calculează în 20–400 ms. Timpul apare pe pagina raportului („calculat în … ms”).

## 3. Partea de aplicație

| Fișier | Rol |
|---|---|
| `app/lib/rapoarte.js` | **definițiile** rapoartelor: interogarea, coloanele (tip: text, lei, număr, dată), sumarul, graficul |
| `app/lib/export.js` | **exportatoarele**: CSV, Excel, PDF – comune pentru toate rapoartele |
| `app/routes/rapoarte.js` | rutele `/admin/rapoarte`, `/admin/rapoarte/:id`, `/admin/rapoarte/:id/export/:format` + verificarea rolului |
| `app/views/admin/rapoarte.ejs`, `raport.ejs` | lista rapoartelor și pagina unui raport (filtre, sumar, grafic, tabel) |
| `app/lib/fonturi/` | fontul Inter (același ca pe site), cu diacritice românești, pentru PDF |

Un raport se descrie **o singură dată** în `lib/rapoarte.js`. Aceeași definiție produce pagina, CSV-ul, Excel-ul și PDF-ul. Pentru un raport nou se adaugă doar un obiect în listă.

### Cele trei formate

| Format | Bibliotecă | Detalii |
|---|---|---|
| **CSV** | – (text) | separator `;` și virgulă zecimală, ca Excel-ul în limba română să-l deschidă direct în coloane; BOM UTF-8 pentru diacritice; numerele fără separator de mii, ca să rămână numere |
| **Excel (.xlsx)** | `exceljs` | titlu, perioada, cine l-a generat, sumar; antet turcoaz; **valori reale** (numere și date, nu text), deci se pot însuma și sorta; formate `#,##0.00` / `dd.mm.yyyy`; filtre pe coloane; antetul înghețat; rând TOTAL cu formulă `=SUM(...)` |
| **PDF** | `pdfkit` | antet închis cu logo (ca site-ul), sumar în casete, **grafic** (coloane sau bare), tabel pe mai multe pagini cu antetul repetat, rânduri alternante, „Pagina X din Y”, A4 portret sau peisaj după numărul de coloane |

Rapoartele cu foarte multe rânduri (comenzi, service) se limitează în PDF la primele 1.000 de rânduri, cu o notă la final. Un PDF de 150.000 de rânduri ar avea peste 3.000 de pagini. CSV-ul și Excel-ul conțin toate rândurile.

![Raport vânzări lunare](../screenshots/12_raport_vanzari_lunare.jpg)
![Raport PDF](../screenshots/15_raport_pdf.jpg)

## 4. Cum demonstrezi la susținere

1. Login ca **Administrator** → meniul **📑 Rapoarte** → **Vânzări lunare**:
   - apasă „Anul acesta” → graficul se actualizează;
   - descarcă **PDF** și **Excel**;
   - în Excel arată că valorile sunt numere: selectează coloana → Excel afișează Suma.
2. **Top produse** → explică `RANK() OVER (...)` (funcție fereastră).
3. **Comenzi** → filtru status „Anulată”, perioada „Tot istoricul” → **CSV** → se deschide direct în Excel, cu diacritice.
4. Login ca **Angajat** → Rapoarte: vede doar 4. `/admin/rapoarte/vanzari-lunare` → **403**.
5. În pgAdmin: `SELECT * FROM v_raport_vanzari_lunare ORDER BY luna;` – același rezultat ca în aplicație.

Pentru crearea view-urilor pe laptop: `scripts\ruleaza_etapa5.bat` (dublu-click).
