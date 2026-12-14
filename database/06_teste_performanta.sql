-- =====================================================================
--  TECHGUARD – Etapa 4: Performanță
--  Fișier: 06_teste_performanta.sql
--  Rulează cu EXPLAIN ANALYZE cele mai folosite interogări ale aplicației
--  (copiate din app/routes/*.js). Se rulează de DOUĂ ori:
--     1) înainte de 05_indecsi.sql  → rezultat_performanta_INAINTE.txt
--     2) după 05_indecsi.sql        → rezultat_performanta_DUPA.txt
--  și se compară „Execution Time” și tipul de scanare (Seq Scan / Index Scan).
--
--  EXPLAIN ANALYZE = execută interogarea și arată PLANUL ales de PostgreSQL
--  (cum citește tabelele) + timpul real. BUFFERS = câte pagini de 8 KB a citit.
-- =====================================================================
SET client_encoding = 'UTF8';
SET max_parallel_workers_per_gather = 0;   -- planuri simple, ușor de comparat

\echo '######## T1. Autentificare: caută utilizatorul după email (routes/auth.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT u.id_utilizator, u.nume, u.prenume, u.email, u.parola_hash, u.activ, r.nume_rol
FROM utilizatori u JOIN roluri r ON r.id_rol = u.id_rol
WHERE LOWER(u.email) = 'client2500@volum.techguard.ro';

\echo '######## T2. Căutare live în bara de sus: „rtx” (routes/public.js /api/cautare) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT p.id_produs, p.nume, p.pret, p.stoc, p.imagine_url, m.nume AS marca
FROM produse p JOIN marci m ON m.id_marca = p.id_marca
WHERE p.activ AND (p.nume ILIKE '%rtx%' OR m.nume ILIKE '%rtx%' OR p.cod_produs ILIKE '%rtx%')
ORDER BY p.stoc = 0, p.nume
LIMIT 6;

\echo '######## T3. Admin › Produse: căutare după nume sau cod în TOATE produsele (routes/admin.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT p.id_produs, p.cod_produs, p.nume, p.pret, p.stoc, p.activ
FROM produse p
WHERE (p.nume ILIKE '%ultra 4321%' OR p.cod_produs ILIKE '%ultra 4321%')
ORDER BY p.id_produs DESC LIMIT 20;

\echo '######## T4. Catalog: o categorie, sortat după noutate, pagina 1 (routes/public.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT p.id_produs, p.nume, p.pret, p.stoc, p.imagine_url, m.nume AS marca, c.nume AS categorie
FROM produse p
JOIN marci m     ON m.id_marca = p.id_marca
JOIN categorii c ON c.id_categorie = p.id_categorie
WHERE p.activ AND (c.id_categorie = 1 OR c.id_parinte = 1)
ORDER BY p.data_adaugare DESC, p.id_produs DESC
LIMIT 12;

\echo '######## T5. Contul meu › Comenzile mele: istoricul unui client (routes/client.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT c.id_comanda, c.numar_comanda, c.data_comanda, c.status, c.total
FROM comenzi c
WHERE c.id_utilizator = (SELECT id_utilizator FROM utilizatori WHERE email = 'client2500@volum.techguard.ro')
ORDER BY c.data_comanda DESC;

\echo '######## T6. Bara LIVE: comenzile din ultimele 7 zile (routes/public.js /api/live) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT COUNT(*) FROM comenzi
WHERE status <> 'anulata' AND data_comanda >= TIMESTAMP '2026-12-14' - INTERVAL '7 days';

\echo '######## T7. „Activitate recentă”: ultimele 10 comenzi + primul produs (JOIN LATERAL) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT c.id_comanda, c.data_comanda, u.prenume, p.nume
FROM comenzi c
JOIN utilizatori u ON u.id_utilizator = c.id_utilizator
JOIN LATERAL (SELECT d.id_produs FROM detalii_comanda d
              WHERE d.id_comanda = c.id_comanda ORDER BY d.pret_unitar DESC LIMIT 1) d1 ON TRUE
JOIN produse p ON p.id_produs = d1.id_produs
WHERE c.status <> 'anulata'
ORDER BY c.data_comanda DESC
LIMIT 10;

\echo '######## T8. Pagina produsului: de câte ori a fost vândut (routes/public.js /api/stoc/:id) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT COALESCE(SUM(d.cantitate), 0)
FROM detalii_comanda d
JOIN comenzi c ON c.id_comanda = d.id_comanda AND c.status <> 'anulata'
WHERE d.id_produs = 30;

\echo '######## T8b. Aceeași informație, interogare RESCRISĂ: toate vânzările MINUS cele anulate (NOT EXISTS) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT COALESCE(SUM(d.cantitate), 0)
FROM detalii_comanda d
WHERE d.id_produs = 30
  AND NOT EXISTS (SELECT 1 FROM comenzi c WHERE c.id_comanda = d.id_comanda AND c.status = 'anulata');

\echo '######## T9. Admin › Stocuri: istoricul unui produs, cele mai noi 100 (routes/admin.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT ms.* FROM miscari_stoc ms
WHERE ms.id_produs = 30
ORDER BY ms.data_miscare DESC, ms.id_miscare DESC
LIMIT 100;

\echo '######## T10. Admin › Comenzi: filtru „plasată”, cele mai noi (routes/admin.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT c.id_comanda, c.numar_comanda, c.data_comanda, c.total
FROM comenzi c
WHERE c.status = 'plasata'
ORDER BY c.data_comanda DESC
LIMIT 25;

\echo '######## T11. Prima pagină: cele mai vândute 8 produse (routes/public.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT p.id_produs, p.nume, SUM(dc.cantitate) AS bucati_vandute
FROM detalii_comanda dc
JOIN comenzi co ON co.id_comanda = dc.id_comanda AND co.status <> 'anulata'
JOIN produse p  ON p.id_produs = dc.id_produs AND p.activ
GROUP BY p.id_produs
ORDER BY bucati_vandute DESC, p.nume
LIMIT 8;

\echo '######## T11b. Cele mai vândute 8 produse, citite din VIEW-ul MATERIALIZAT mv_vanzari_produse ########'
\echo '(view-ul există doar după 05_indecsi.sql – înainte, testul dă eroare, e normal)'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT p.id_produs, p.nume, v.bucati_vandute
FROM mv_vanzari_produse v
JOIN produse p ON p.id_produs = v.id_produs AND p.activ
ORDER BY v.bucati_vandute DESC, p.nume
LIMIT 8;

\echo '######## T12. Cererile de service ale unui client (routes/client.js) ########'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT cs.numar_cerere, cs.status, cs.data_cerere
FROM cereri_service cs
WHERE cs.id_client = (SELECT id_utilizator FROM utilizatori WHERE email = 'client2500@volum.techguard.ro')
ORDER BY cs.data_cerere DESC;

\echo '######## T13. Ștergerea unei comenzi: verificarea cheii străine miscari_stoc.id_comanda ########'
\echo '(într-o tranzacție anulată cu ROLLBACK – nu se șterge nimic de fapt)'
BEGIN;
SET LOCAL session_replication_role = origin;
SELECT id_comanda AS idc FROM comenzi WHERE numar_comanda = 'TG-V-000100' \gset
DELETE FROM miscari_stoc    WHERE id_comanda = :idc;
DELETE FROM detalii_comanda WHERE id_comanda = :idc;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
DELETE FROM comenzi WHERE id_comanda = :idc;
ROLLBACK;
