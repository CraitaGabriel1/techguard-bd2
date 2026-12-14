-- =====================================================================
--  TECHGUARD – Etapa 4: Performanță
--  Fișier: 05_indecsi.sql  →  indecșii bazei de date
--
--  PostgreSQL creează AUTOMAT un index doar pentru PRIMARY KEY și UNIQUE.
--  Pentru cheile străine și pentru coloanele din WHERE / ORDER BY trebuie
--  să-i creăm noi. Fiecare index de mai jos are scris ce interogare ajută
--  (testul T1…T13 din 06_teste_performanta.sql).
--
--  Tipuri de index folosite:
--    • B-tree (implicit)  – egalitate, intervale, sortare
--    • index COMPUS       – mai multe coloane, ex. (client, dată)
--    • index pe EXPRESIE  – LOWER(email)
--    • index PARȚIAL      – doar rândurile care respectă un WHERE
--    • INCLUDE (covering) – coloane extra, ca să nu mai citim tabelul
--    • GIN + pg_trgm      – căutare cu ILIKE '%text%'
--
--  Rulare: psql -U postgres -d techguard -f 05_indecsi.sql
--  Scriptul poate fi rulat de mai multe ori (IF NOT EXISTS).
-- =====================================================================
SET client_encoding = 'UTF8';
\timing on

-- Extensia pentru căutarea după fragmente de text (trigrame)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------
-- UTILIZATORI
-- ---------------------------------------------------------------------
-- T1 – login: WHERE LOWER(email) = ...
-- Indexul UNIQUE existent pe „email” NU poate fi folosit pentru LOWER(email),
-- deci facem un index pe EXPRESIE (și unic: nu pot exista două conturi
-- care diferă doar prin litere mari/mici).
CREATE UNIQUE INDEX IF NOT EXISTS idx_utilizatori_email_lower ON utilizatori (LOWER(email));
-- FK utilizatori.id_rol (filtrul pe rol din Admin › Utilizatori)
CREATE INDEX IF NOT EXISTS idx_utilizatori_rol ON utilizatori (id_rol);

-- ---------------------------------------------------------------------
-- PRODUSE
-- ---------------------------------------------------------------------
-- T4 – catalogul: produse ACTIVE dintr-o categorie, cele mai noi primele.
-- Index PARȚIAL: conține doar produsele active (cele arhivate nu ocupă loc).
CREATE INDEX IF NOT EXISTS idx_produse_activ_categorie
    ON produse (id_categorie, data_adaugare DESC) WHERE activ;
-- T11b – lista produselor active (index PARȚIAL: 36 de intrări, nu 50.000)
CREATE INDEX IF NOT EXISTS idx_produse_active ON produse (id_produs) WHERE activ;
-- FK produse.id_categorie (Admin › Categorii numără produsele fiecărei categorii;
-- ștergerea unei categorii verifică dacă are produse)
CREATE INDEX IF NOT EXISTS idx_produse_categorie ON produse (id_categorie);
-- FK produse.id_marca (filtrul pe marcă, ștergerea unei mărci)
CREATE INDEX IF NOT EXISTS idx_produse_marca ON produse (id_marca);
-- T2, T3 – căutare ILIKE '%rtx%': un B-tree nu ajută (textul nu începe cu
-- fragmentul căutat). GIN + trigrame împarte textul în grupuri de 3 litere.
CREATE INDEX IF NOT EXISTS idx_produse_nume_trgm ON produse USING GIN (nume gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_produse_cod_trgm  ON produse USING GIN (cod_produs gin_trgm_ops);

-- ---------------------------------------------------------------------
-- COMENZI
-- ---------------------------------------------------------------------
-- T5 – „Comenzile mele”: comenzile unui client, cele mai noi primele (index COMPUS)
CREATE INDEX IF NOT EXISTS idx_comenzi_client_data ON comenzi (id_utilizator, data_comanda DESC);
-- T6, T7 – bara LIVE, activitatea recentă, vânzările lunii (după dată)
CREATE INDEX IF NOT EXISTS idx_comenzi_data ON comenzi (data_comanda DESC);
-- T10 – Admin › Comenzi filtrate după status, cele mai noi primele
CREATE INDEX IF NOT EXISTS idx_comenzi_status_data ON comenzi (status, data_comanda DESC);
-- T8b – index PARȚIAL doar cu comenzile anulate (~6%): interogarea „câte bucăți
-- s-au vândut” scade comenzile anulate cu NOT EXISTS, citind doar acest index mic.
CREATE INDEX IF NOT EXISTS idx_comenzi_anulate ON comenzi (id_comanda) WHERE status = 'anulata';

-- ---------------------------------------------------------------------
-- DETALII_COMANDA  (PK = (id_comanda, id_produs) acoperă căutarea după comandă)
-- ---------------------------------------------------------------------
-- T8, T11 – vânzările unui produs. INCLUDE (cantitate) → index „acoperitor”:
-- suma se poate calcula direct din index (Index Only Scan).
CREATE INDEX IF NOT EXISTS idx_detalii_produs ON detalii_comanda (id_produs) INCLUDE (cantitate, id_comanda);

-- ---------------------------------------------------------------------
-- MISCARI_STOC
-- ---------------------------------------------------------------------
-- T9 – Admin › Stocuri: istoricul unui produs, cele mai noi primele
-- (aceeași ordine ca în ORDER BY data_miscare DESC, id_miscare DESC → fără sortare)
CREATE INDEX IF NOT EXISTS idx_miscari_produs_data ON miscari_stoc (id_produs, data_miscare DESC, id_miscare DESC);
-- Admin › Stocuri fără filtru: ultimele 100 de mișcări din tot magazinul
CREATE INDEX IF NOT EXISTS idx_miscari_data ON miscari_stoc (data_miscare DESC, id_miscare DESC);
-- T13 – FK miscari_stoc.id_comanda: la ștergerea/actualizarea unei comenzi,
-- PostgreSQL verifică dacă există mișcări care o folosesc. Fără index = Seq Scan
-- pe tot tabelul pentru FIECARE comandă. Index PARȚIAL: doar rândurile cu comandă.
CREATE INDEX IF NOT EXISTS idx_miscari_comanda ON miscari_stoc (id_comanda) WHERE id_comanda IS NOT NULL;
-- FK miscari_stoc.id_utilizator (ON DELETE SET NULL la ștergerea unui utilizator)
CREATE INDEX IF NOT EXISTS idx_miscari_utilizator ON miscari_stoc (id_utilizator) WHERE id_utilizator IS NOT NULL;

-- ---------------------------------------------------------------------
-- COS_PRODUSE  (PK = (id_cos, id_produs))
-- ---------------------------------------------------------------------
-- FK cos_produse.id_produs (ștergerea/dezactivarea unui produs scoate produsul din coșuri)
CREATE INDEX IF NOT EXISTS idx_cos_produse_produs ON cos_produse (id_produs);

-- ---------------------------------------------------------------------
-- CERERI_SERVICE și ISTORIC_SERVICE
-- ---------------------------------------------------------------------
-- T12 – cererile unui client, cele mai noi primele
CREATE INDEX IF NOT EXISTS idx_cereri_client_data ON cereri_service (id_client, data_cerere DESC);
-- Admin › Cereri service filtrate după status
CREATE INDEX IF NOT EXISTS idx_cereri_status_data ON cereri_service (status, data_cerere DESC);
-- FK-uri: tehnicianul alocat, serviciul ales
CREATE INDEX IF NOT EXISTS idx_cereri_angajat  ON cereri_service (id_angajat) WHERE id_angajat IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cereri_serviciu ON cereri_service (id_serviciu);
-- Cronologia unei reparații (FK istoric_service.id_cerere)
CREATE INDEX IF NOT EXISTS idx_istoric_cerere ON istoric_service (id_cerere, data_modificare);

-- ---------------------------------------------------------------------
-- CATEGORII – FK id_parinte (meniul: subcategoriile unei categorii)
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_categorii_parinte ON categorii (id_parinte);

-- =====================================================================
-- VIEW MATERIALIZAT – vânzările pe produs (T11, „cele mai vândute”)
-- Agregarea a ~350.000 de rânduri la fiecare afișare a primei pagini e
-- scumpă chiar și cu indecși. Rezultatul se salvează ca tabel și se
-- reîmprospătează periodic de aplicație (REFRESH ... CONCURRENTLY nu
-- blochează citirile; are nevoie de un index UNIC pe view).
-- =====================================================================
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_vanzari_produse AS
SELECT dc.id_produs,
       SUM(dc.cantitate)                  AS bucati_vandute,
       SUM(dc.cantitate * dc.pret_unitar) AS valoare_vanzari,
       COUNT(DISTINCT dc.id_comanda)      AS nr_comenzi
FROM detalii_comanda dc
JOIN comenzi co ON co.id_comanda = dc.id_comanda AND co.status <> 'anulata'
GROUP BY dc.id_produs;
CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_vanzari_produse ON mv_vanzari_produse (id_produs);
CREATE INDEX IF NOT EXISTS idx_mv_vanzari_bucati ON mv_vanzari_produse (bucati_vandute DESC);
REFRESH MATERIALIZED VIEW mv_vanzari_produse;

-- Statistici noi pentru planificator, după crearea indecșilor
ANALYZE;

\echo '=== Indecșii creați (fără cei automați ai cheilor primare) ==='
SELECT tablename AS tabel, indexname AS index,
       pg_size_pretty(pg_relation_size(indexname::regclass)) AS dimensiune
FROM pg_indexes
WHERE schemaname = 'public' AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;
