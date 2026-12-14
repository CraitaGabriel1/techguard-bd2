# TECHGUARD – Etapa 3: Autentificare și roluri

**Ce cere etapa:** sistem de autentificare și înregistrare, minimum 3 roluri de utilizatori și permisiuni diferite pentru fiecare rol.

**Pe scurt:**
- 3 roluri, salvate în tabela `roluri`: **Client, Angajat, Administrator**. Pe lângă ele există **Vizitatorul**, adică un utilizator neautentificat.
- Parolele se salvează **criptat**, cu bcrypt.
- Cine este logat se reține într-o **sesiune** (`express-session`).
- Fiecare pagină este protejată de un **middleware** care verifică rolul.

---

## 1. Modelul de date

```
roluri (id_rol PK, nume_rol UNIQUE, descriere)
   1
   │  un rol are mai mulți utilizatori
   N
utilizatori (id_utilizator PK, id_rol FK → roluri, email UNIQUE, parola_hash, activ, ...)
```

| id_rol | nume_rol | Cine este |
|---|---|---|
| 1 | Client | se înregistrează singur din site |
| 2 | Angajat | creat de administrator; lucrează în magazin și în service |
| 3 | Administrator | gestionează tot, inclusiv utilizatorii și rolurile |

- Coloana `activ` permite **blocarea unui cont** fără să fie șters. Ștergerea nu e posibilă oricum dacă utilizatorul are comenzi (cheie străină `ON DELETE RESTRICT`).
- Indexul pe expresie `idx_utilizatori_email_lower ON utilizatori (LOWER(email))` (Etapa 4) are două roluri:
  - face login-ul rapid;
  - împiedică două conturi care diferă doar prin litere mari/mici (`Ana@x.ro` și `ana@x.ro`).

## 2. Fluxurile

### Înregistrare (`POST /inregistrare`, fișierul `routes/auth.js`)
1. Se validează câmpurile: nume, prenume, email, parolă de minimum 8 caractere, confirmarea parolei.
2. Se verifică dacă emailul există deja: `SELECT 1 FROM utilizatori WHERE LOWER(email) = $1`.
3. Parola se criptează cu `bcrypt.hash(parola, 10)`. În baza de date ajunge doar **hash-ul**, ex. `$2b$10$VI2i94Om…`.
4. Se face `INSERT` cu rolul **Client**. Rolul nu vine din formular, ci e fixat în SQL: `(SELECT id_rol FROM roluri WHERE nume_rol = 'Client')`. Astfel nimeni nu își poate da singur rolul de Administrator.
5. Utilizatorul este autentificat automat.

### Autentificare (`POST /login`)
1. Se caută utilizatorul după email, împreună cu rolul (`JOIN roluri`).
2. Parola introdusă se compară cu hash-ul: `bcrypt.compare(parola, parola_hash)`.
3. La eroare, mesajul e același pentru „email inexistent” și „parolă greșită”. Așa nu se poate afla ce emailuri au cont.
4. Dacă `activ = FALSE` → „Contul tău este blocat”.
5. În sesiune se salvează doar `{ id, nume, prenume, email, rol }`, **niciodată parola**.
6. Redirecționarea după login:
   - Clientul ajunge pe prima pagină;
   - Angajatul și Administratorul ajung în panoul `/admin`;
   - dacă utilizatorul încercase să deschidă o pagină protejată, revine pe acea pagină.

### Ieșire din cont (`POST /logout`)
`req.session.destroy()` șterge sesiunea de pe server. Ieșirea e un formular `POST`, nu un link, ca să nu poată fi declanșată din greșeală de un simplu link.

## 3. Cum se verifică permisiunile (`middleware/auth.js`)

```js
necesitaLogin                          // orice utilizator autentificat
necesitaRol('Angajat', 'Administrator') // doar rolurile enumerate
```
- **Neautentificat** → este trimis la `/login`, cu mesajul „Trebuie să te autentifici”.
- **Autentificat, dar rol nepotrivit** → pagina **403 – Acces interzis**.

Exemple de folosire:
```js
router.use(necesitaRol('Angajat', 'Administrator'));    // tot panoul /admin
router.get('/utilizatori', doarAdmin, ...);             // doar Administrator
router.get('/cont/comenzi', doarClient, ...);           // doar Client
```

Pe lângă rol, se verifică și **proprietarul datelor**. Un client vede doar comenzile lui:
```sql
SELECT * FROM comenzi WHERE id_comanda = $1 AND id_utilizator = $2   -- $2 = id-ul din sesiune
```
Dacă schimbă manual numărul din adresă (`/cont/comenzi/5` → `/cont/comenzi/6`), primește „Comanda nu există”.

## 4. Matricea permisiunilor

| Funcționalitate | Vizitator | Client | Angajat | Administrator |
|---|:---:|:---:|:---:|:---:|
| Catalog, căutare, pagina produsului, pagina Service | ✅ | ✅ | ✅ | ✅ |
| Cont nou / login | ✅ | – | – | – |
| Coș, plasare comandă | (cere login) | ✅ | ❌ | ❌ |
| Comenzile mele, anulare comandă „plasată” | – | ✅ doar ale lui | – | – |
| Cerere de service, istoricul reparației | – | ✅ doar ale lui | – | – |
| Editare date personale, schimbare parolă | – | ✅ | ✅ | ✅ |
| Panou de administrare (statistici LIVE) | ❌ | ❌ (403) | ✅ | ✅ |
| Produse, Stocuri, Mărci – CRUD | ❌ | ❌ | ✅ | ✅ |
| Comenzi – schimbare status | ❌ | ❌ | ✅ | ✅ |
| Cereri service – tehnician, status, costuri | ❌ | ❌ | ✅ | ✅ |
| Rapoarte operaționale: comenzi, produse, stocuri, service | ❌ | ❌ | ✅ | ✅ |
| Rapoarte financiare: vânzări lunare, pe categorii, top produse | ❌ | ❌ | ❌ (403) | ✅ |
| Categorii, Servicii – CRUD | ❌ | ❌ | ❌ (403) | ✅ |
| Utilizatori: creare, rol, blocare, ștergere | ❌ | ❌ | ❌ (403) | ✅ |

Meniul se adaptează după rol: linkurile la care utilizatorul nu are acces nici nu apar (în `views/partials/header.ejs` și `views/admin/_header.ejs`). Verificarea reală se face însă **pe server**. Chiar dacă cineva scrie adresa manual, primește 403.

## 5. Protecții suplimentare

| Risc | Protecție |
|---|---|
| Parole furate din baza de date | doar hash bcrypt, cu *salt* (10 runde) – parola nu poate fi „decriptată” |
| SQL Injection | toate interogările au parametri `$1, $2…` (pachetul `pg`) – textul introdus nu devine niciodată cod SQL |
| Redirecționare către alt site după login (*open redirect*) | `?next=` se acceptă doar dacă începe cu „/” (adresă internă): `/^\/(?!\/)/` |
| Administratorul se blochează singur | nu își poate dezactiva contul, nu își poate scoate rolul și nu își poate șterge contul |
| Client care accesează datele altui client | fiecare interogare de client filtrează după `id_utilizator` din sesiune |
| Sesiune furată / uitată deschisă | cookie-ul expiră după 8 ore; logout distruge sesiunea pe server |
| Cont compromis | administratorul îl poate bloca (`activ = FALSE`) fără să piardă istoricul comenzilor |

## 6. Cum demonstrezi la susținere

Parola pentru toate conturile de test este `Parola123!`.

1. **Vizitator:** deschide `/admin` → ești trimis la login.
2. **Client** (`mihai.ionescu@gmail.com`):
   - adaugă în coș, plasează o comandă;
   - deschide `/admin` → **403 Acces interzis**.
3. **Angajat** (`andrei.popa@techguard.ro`):
   - panoul admin funcționează;
   - meniul **nu** are Categorii, Servicii, Utilizatori;
   - `/admin/utilizatori` → 403;
   - Rapoarte: vede 4 rapoarte, iar `/admin/rapoarte/vanzari-lunare` → 403.
4. **Administrator** (`admin@techguard.ro`): are acces la tot. Poate:
   - schimba rolul unui utilizator;
   - bloca un cont, apoi încerca login cu acel cont → „Contul tău este blocat”.
5. În pgAdmin: `SELECT email, parola_hash FROM utilizatori LIMIT 3;` → parolele sunt doar hash-uri.
