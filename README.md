<p align="center">
  <img src="app/public/img/logo.png" alt="TECHGUARD" height="90">
</p>

# TECHGUARD – Magazin online IT & Gaming

Proiect pentru disciplina **Baze de Date Avansate** (2026–2027)
Student: **Crăița Gabriel Ștefan** · Grupa **22C31A** · Universitatea „Dunărea de Jos” din Galați

Magazin online pentru produse IT & Gaming (componente, calculatoare, laptopuri, console,
periferice, jocuri), cu zonă proprie de **service** pentru mentenanță și reparații.

![Prima pagină](docs/screenshots/01_acasa.jpg)

## Etapele proiectului
| Etapă | Conținut | Stare | Documentație |
|---|---|---|---|
| 0 – Tema | Domeniu, funcționalități, roluri | ✅ Finalizată | [`docs/Etapa0`](docs/Etapa0) |
| 1 – Modelare | 13 tabele, relații, PK/FK, date de test | ✅ Finalizată | [`docs/Etapa1`](docs/Etapa1) |
| 2 – CRUD | Magazin, coș, comenzi, panou de administrare | ✅ Finalizată | [`docs/Etapa2`](docs/Etapa2/Etapa2_CRUD.md) |
| 3 – Autentificare | Înregistrare, login, 3 roluri, matricea permisiunilor | ✅ Finalizată | [`docs/Etapa3`](docs/Etapa3/Etapa3_Autentificare.md) |
| 4 – Performanță | 150.000 comenzi de test, 24 indecși, view materializat, load test | ✅ Finalizată | [`docs/Etapa4`](docs/Etapa4/Etapa4_Performanta.md) |
| 5 – Rapoarte | 7 rapoarte, export PDF / Excel / CSV | ✅ Finalizată | [`docs/Etapa5`](docs/Etapa5/Etapa5_Rapoarte.md) |
| 6 – Susținere | Prezentare + ghid cu întrebări și răspunsuri | ✅ Finalizată | [`docs/Etapa6`](docs/Etapa6/Ghid_sustinere.md) |

### Rezultatul optimizării (Etapa 4)
Load test cu 20 de utilizatori simultani: **prima pagină 1 → 193 cereri/s** (latență 9 s → 0,1 s),
activitatea recentă 606 ms → 0,4 ms la nivel SQL.

![Load test](docs/Etapa4/grafic_cereri_pe_secunda.png)

## Funcționalități
**Magazin (oricine):** prima pagină cu banner rotativ și categorii cu „de la X lei”, rânduri glisante cu cele mai
vândute produse și noutăți, catalog cu filtre (stoc, preț, marcă), sortare și paginare, **căutare cu sugestii live**,
pagina produsului cu specificații tehnice (JSONB) și **stoc actualizat în timp real**.

**Client:** cont nou și autentificare, coș de cumpărături (adăugare fără reîncărcarea paginii), plasarea comenzii
(tranzacție), istoricul comenzilor, anularea unei comenzi „plasate”, **cerere de service în 4 pași**
(dispozitiv → serviciu → detalii → confirmare, cu cost și dată estimată), istoricul reparației, editarea datelor și a parolei.

**Angajat:** panou de administrare **LIVE** (statistici și comenzi noi actualizate automat la 5 secunde),
produse, stocuri (mișcări de stoc), mărci, comenzi (schimbare status), cereri de service (tehnician, status, costuri).

**Administrator:** tot ce face angajatul + categorii, servicii și utilizatori (roluri, blocare cont) și rapoartele financiare.

**Rapoarte (Etapa 5):** vânzări lunare, vânzări pe categorii, top produse, comenzi, produse, stocuri, service –
fiecare cu filtre, grafic și export **PDF, Excel și CSV** (angajatul vede doar rapoartele operaționale).

**Pagina de întâmpinare:** la prima vizită, logo-ul TECHGUARD apare animat, apoi „zboară” în antetul paginii de autentificare
(View Transitions API; în browserele mai vechi, o perdea animată). Se poate revedea din subsol › „Animația de bun venit”.

**Interfață:** iconițe SVG proprii (liniare, fine), temă întunecată cu accent turcoaz (identitatea TechGuard), aceeași în magazin și în panoul de administrare, animații la scroll, slidere cu animație
cursivă, bandă derulantă și indicatori LIVE (date reale din BD), notificări toast, ferestre de confirmare proprii,
meniuri animate, derulare lină a paginii.

## Capturi de ecran
| Catalog | Pagina produsului |
|---|---|
| ![Catalog](docs/screenshots/02_catalog.jpg) | ![Produs](docs/screenshots/03_produs.jpg) |
| **Coș** | **Comandă client** |
| ![Coș](docs/screenshots/05_cos.jpg) | ![Comandă](docs/screenshots/06_comanda_client.jpg) |
| **Panou de administrare** | **Administrare produse** |
| ![Admin](docs/screenshots/07_admin_panou.jpg) | ![Produse](docs/screenshots/08_admin_produse.jpg) |
| **Cerere de service – 4 pași** | **Cerere de service (admin)** |
| ![Service](docs/screenshots/04_service.jpg) | ![Service admin](docs/screenshots/09_admin_service.jpg) |
| **Utilizatori** | **Rapoarte** |
| ![Utilizatori](docs/screenshots/10_admin_utilizatori.jpg) | ![Rapoarte](docs/screenshots/11_admin_rapoarte.jpg) |
| **Raport vânzări lunare** | **Raport exportat în PDF** |
| ![Vânzări](docs/screenshots/12_raport_vanzari_lunare.jpg) | ![PDF](docs/screenshots/15_raport_pdf.jpg) |

## Structura proiectului
```
PROIECT BD/
├── README.md                         ← această pagină
├── app/                              ← aplicația web (Node.js + Express + EJS)
│   ├── server.js                     ← pornește serverul, sesiunile, meniul comun
│   ├── db.js                         ← conexiunea la PostgreSQL (Pool)
│   ├── .env.example                  ← model pentru setările bazei de date
│   ├── routes/
│   │   ├── public.js                 ← acasă, catalog, căutare, produs, service
│   │   ├── auth.js                   ← login, înregistrare, logout
│   │   ├── client.js                 ← coș, comandă, contul meu
│   │   ├── admin.js                  ← panoul de administrare (CRUD, paginare)
│   │   └── rapoarte.js               ← Admin › Rapoarte + export PDF/Excel/CSV
│   ├── lib/
│   │   ├── operatii.js               ← operații în tranzacții (comandă, stoc, service)
│   │   ├── performanta.js            ← cache + view materializat (Etapa 4)
│   │   ├── rapoarte.js               ← definițiile celor 7 rapoarte (Etapa 5)
│   │   ├── export.js                 ← generarea CSV / XLSX / PDF
│   │   └── fonturi/                  ← fontul Inter pentru PDF (diacritice)
│   ├── tests/load_test.js            ← testul de încărcare (autocannon)
│   ├── middleware/auth.js            ← verificarea rolurilor
│   ├── views/                        ← paginile (EJS): magazin, cont, admin, partials
│   └── public/                       ← CSS, JavaScript (animații, live), logo, imaginile produselor
├── database/                         ← baza de date PostgreSQL
│   ├── 01_schema.sql                 ← creează cele 13 tabele
│   ├── 02_date_test.sql              ← datele de test (fixtures)
│   ├── 03_verificare.sql             ← interogări de verificare
│   ├── 04_date_volum.sql             ← 150.000 comenzi pentru testele de performanță
│   ├── 04b_sterge_date_volum.sql     ← revenire la datele de test
│   ├── 05_indecsi.sql                ← indecșii + view-ul materializat
│   ├── 05b_sterge_indecsi.sql        ← starea „fără indecși” (pentru comparație)
│   ├── 06_teste_performanta.sql      ← 15 interogări cu EXPLAIN ANALYZE
│   ├── 07_rapoarte.sql               ← view-urile pentru rapoarte
│   └── rezultat_*.txt                ← rezultatele rulărilor (verificare, performanță înainte/după)
├── docs/                             ← documentația fiecărei etape
│   ├── Etapa0/  TECHGUARD_Etapa0_Tema.pdf
│   ├── Etapa1/  TECHGUARD_Etapa1_Modelare.pdf, ERD, normalizare
│   ├── Etapa2/  Etapa2_CRUD.md (arhitectură, CRUD, descrierea paginilor)
│   ├── Etapa3/  Etapa3_Autentificare.md (roluri, permisiuni, securitate)
│   ├── Etapa4/  Etapa4_Performanta.md, rezultatele load test-ului, grafice
│   ├── Etapa5/  Etapa5_Rapoarte.md
│   ├── Etapa6/  TECHGUARD_Prezentare.pptx, Ghid_sustinere.md
│   └── screenshots/                  ← capturi de ecran ale aplicației
└── scripts/                          ← scripturi de lucru (dublu-click)
    ├── ruleaza_etapa1.bat            ← creează și populează baza de date
    ├── ruleaza_etapa4.bat            ← date de volum + performanță înainte/după indecși
    ├── ruleaza_etapa5.bat            ← view-urile pentru rapoarte
    ├── load_test.bat                 ← testul de încărcare (cu site-ul pornit)
    ├── porneste_site.bat             ← pornește site-ul (http://localhost:3000)
    ├── publica_github.bat            ← urcă modificările pe GitHub (cere un mesaj)
    └── publica_rapid.bat             ← urcă modificările pe GitHub fără întrebări
```

## Instalare și pornire
1. **Baza de date** – dublu-click pe `scripts\ruleaza_etapa1.bat` și introdu parola utilizatorului `postgres`.
2. **Node.js** – instalează versiunea LTS de pe https://nodejs.org
3. **Setări** – copiază `app\.env.example` ca `app\.env` și completează `DB_PASSWORD=` cu parola de PostgreSQL.
4. **Pornire** – dublu-click pe `scripts\porneste_site.bat` → se deschide http://localhost:3000
5. **Performanță și rapoarte** – `scripts\ruleaza_etapa4.bat`, apoi `scripts\ruleaza_etapa5.bat`

<details>
<summary>Crearea bazei de date manual, din PowerShell</summary>

```powershell
cd "A:\PROIECT BD"
$psql = "A:\APLICATII\POSTGRESS\bin\psql.exe"
& $psql -U postgres -c "CREATE DATABASE techguard"
& $psql -U postgres -d techguard -f database\01_schema.sql
& $psql -U postgres -d techguard -f database\02_date_test.sql
& $psql -U postgres -d techguard -f database\03_verificare.sql
```
</details>

## Conturi de test
Parola pentru toate conturile: `Parola123!`
| Rol | Email |
|---|---|
| Administrator | `admin@techguard.ro` |
| Angajat | `andrei.popa@techguard.ro` |
| Client | `mihai.ionescu@gmail.com` |

## Tehnologii
- **Bază de date:** PostgreSQL 18 – 13 tabele, chei străine, constrângeri `CHECK`/`UNIQUE`, JSONB, tranzacții
- **Server:** Node.js + Express, pachetul `pg` (SQL scris manual, parametrizat)
- **Pagini:** EJS + CSS propriu (temă întunecată pentru magazin, temă deschisă pentru administrare)
- **Autentificare:** `express-session` + parole criptate cu `bcryptjs`
- **Performanță:** indecși B-tree / compuși / parțiali / pe expresie / GIN `pg_trgm`, view materializat, `autocannon`
- **Rapoarte:** view-uri SQL, funcții fereastră, `pdfkit` (PDF), `exceljs` (Excel), CSV
