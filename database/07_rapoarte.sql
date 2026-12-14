-- =====================================================================
--  TECHGUARD – Etapa 5: Rapoarte
--  Fișier: 07_rapoarte.sql  →  VIEW-uri (interogări salvate în baza de date)
--
--  Fiecare raport din aplicație (Admin › Rapoarte) citește dintr-un VIEW.
--  Avantaje:
--    • logica raportului (JOIN-uri, GROUP BY, calcule) stă în baza de date,
--      o singură dată, nu copiată în cod;
--    • view-ul se poate folosi direct și din pgAdmin / psql:
--         SELECT * FROM v_raport_vanzari_lunare;
--    • aplicația adaugă doar filtrele (perioadă, status) și sortarea.
--
--  Rulare: psql -U postgres -d techguard -f 07_rapoarte.sql
-- =====================================================================
SET client_encoding = 'UTF8';

-- ---------------------------------------------------------------------
-- 1. RAPORT PRODUSE – catalogul activ, cu stoc și vânzări
--    Vânzările se calculează din detalii_comanda (comenzi neanulate).
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_raport_produse AS
SELECT p.id_produs,
       p.cod_produs,
       p.nume                                  AS produs,
       COALESCE(cp.nume, c.nume)               AS categorie,
       c.nume                                  AS subcategorie,
       m.nume                                  AS marca,
       p.pret,
       p.stoc,
       p.pret * p.stoc                         AS valoare_stoc,
       COALESCE(v.bucati, 0)                   AS bucati_vandute,
       COALESCE(v.valoare, 0)                  AS valoare_vanzari,
       p.garantie_luni,
       p.activ,
       p.data_adaugare
FROM produse p
JOIN categorii c       ON c.id_categorie = p.id_categorie
LEFT JOIN categorii cp ON cp.id_categorie = c.id_parinte
JOIN marci m           ON m.id_marca = p.id_marca
LEFT JOIN LATERAL (
    SELECT SUM(d.cantitate) AS bucati, SUM(d.cantitate * d.pret_unitar) AS valoare
    FROM detalii_comanda d
    WHERE d.id_produs = p.id_produs
      AND NOT EXISTS (SELECT 1 FROM comenzi co WHERE co.id_comanda = d.id_comanda AND co.status = 'anulata')
) v ON TRUE;

-- ---------------------------------------------------------------------
-- 2. RAPORT COMENZI – o linie pe comandă, cu clientul și numărul de produse
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_raport_comenzi AS
SELECT co.id_comanda,
       co.numar_comanda,
       co.data_comanda,
       u.prenume || ' ' || u.nume              AS client,
       u.email,
       co.oras_livrare                         AS oras,
       co.judet_livrare                        AS judet,
       co.metoda_plata,
       co.status,
       (SELECT SUM(d.cantitate) FROM detalii_comanda d WHERE d.id_comanda = co.id_comanda) AS nr_produse,
       co.total - co.cost_transport            AS valoare_produse,
       co.cost_transport,
       co.total
FROM comenzi co
JOIN utilizatori u ON u.id_utilizator = co.id_utilizator;

-- ---------------------------------------------------------------------
-- 3. VÂNZĂRI LUNARE – comenzile neanulate, grupate pe lună
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_raport_vanzari_lunare AS
SELECT date_trunc('month', co.data_comanda)::date               AS luna,
       COUNT(*)                                                 AS nr_comenzi,
       COUNT(DISTINCT co.id_utilizator)                         AS nr_clienti,
       SUM(co.total)                                            AS venit_total,
       ROUND(AVG(co.total), 2)                                  AS valoare_medie_comanda,
       SUM(co.cost_transport)                                   AS venit_transport
FROM comenzi co
WHERE co.status <> 'anulata'
GROUP BY date_trunc('month', co.data_comanda);

-- ---------------------------------------------------------------------
-- 4. VÂNZĂRI PE CATEGORII – pe categoria principală (relația recursivă)
--    Raportul are nevoie de data comenzii pentru filtrul pe perioadă,
--    de aceea view-ul păstrează rânduri la nivel de produs vândut;
--    agregarea pe categorie se face în aplicație (GROUP BY peste view).
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_vanzari_detaliate AS
SELECT co.data_comanda,
       COALESCE(cp.nume, c.nume)               AS categorie,
       c.nume                                  AS subcategorie,
       m.nume                                  AS marca,
       p.id_produs,
       p.nume                                  AS produs,
       d.cantitate,
       d.pret_unitar,
       d.cantitate * d.pret_unitar             AS valoare,
       co.id_comanda
FROM detalii_comanda d
JOIN comenzi co        ON co.id_comanda = d.id_comanda AND co.status <> 'anulata'
JOIN produse p         ON p.id_produs = d.id_produs
JOIN categorii c       ON c.id_categorie = p.id_categorie
LEFT JOIN categorii cp ON cp.id_categorie = c.id_parinte
JOIN marci m           ON m.id_marca = p.id_marca;

-- ---------------------------------------------------------------------
-- 5. STOCURI – situația stocului pe produs activ + mișcările din ultimele 30 de zile
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_raport_stocuri AS
SELECT p.id_produs,
       p.cod_produs,
       p.nume                                  AS produs,
       COALESCE(cp.nume, c.nume)               AS categorie,
       p.stoc,
       CASE WHEN p.stoc = 0 THEN 'Epuizat'
            WHEN p.stoc <= 5 THEN 'Stoc redus'
            ELSE 'În stoc' END                 AS situatie,
       p.pret,
       p.pret * p.stoc                         AS valoare_stoc,
       COALESCE(ms.intrari_30z, 0)             AS intrari_30_zile,
       COALESCE(ms.iesiri_30z, 0)              AS iesiri_30_zile,
       ms.ultima_miscare
FROM produse p
JOIN categorii c       ON c.id_categorie = p.id_categorie
LEFT JOIN categorii cp ON cp.id_categorie = c.id_parinte
LEFT JOIN LATERAL (
    SELECT SUM(cantitate) FILTER (WHERE cantitate > 0 AND data_miscare >= NOW() - INTERVAL '30 days')  AS intrari_30z,
           -SUM(cantitate) FILTER (WHERE cantitate < 0 AND data_miscare >= NOW() - INTERVAL '30 days') AS iesiri_30z,
           MAX(data_miscare)                                                                           AS ultima_miscare
    FROM miscari_stoc WHERE id_produs = p.id_produs
) ms ON TRUE
WHERE p.activ;

-- ---------------------------------------------------------------------
-- 6. SERVICE – cererile de service cu clientul, serviciul și tehnicianul
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_raport_service AS
SELECT cs.id_cerere,
       cs.numar_cerere,
       cs.data_cerere,
       cl.prenume || ' ' || cl.nume            AS client,
       s.nume                                  AS serviciu,
       cs.tip_dispozitiv,
       cs.marca_dispozitiv || COALESCE(' ' || cs.model_dispozitiv, '') AS dispozitiv,
       an.prenume || ' ' || an.nume            AS tehnician,
       cs.status,
       cs.cost_estimat,
       cs.cost_final,
       cs.data_finalizare,
       EXTRACT(DAY FROM cs.data_finalizare - cs.data_cerere)::int AS zile_rezolvare
FROM cereri_service cs
JOIN servicii s          ON s.id_serviciu = cs.id_serviciu
JOIN utilizatori cl      ON cl.id_utilizator = cs.id_client
LEFT JOIN utilizatori an ON an.id_utilizator = cs.id_angajat;

COMMENT ON VIEW v_raport_produse        IS 'Etapa 5 – raport produse: stoc, valoare stoc, vânzări';
COMMENT ON VIEW v_raport_comenzi        IS 'Etapa 5 – raport comenzi: o linie pe comandă';
COMMENT ON VIEW v_raport_vanzari_lunare IS 'Etapa 5 – vânzări pe lună (comenzi neanulate)';
COMMENT ON VIEW v_vanzari_detaliate     IS 'Etapa 5 – fiecare produs vândut, cu categoria principală (pentru vânzări pe categorii / top produse)';
COMMENT ON VIEW v_raport_stocuri        IS 'Etapa 5 – situația stocurilor + mișcările din ultimele 30 de zile';
COMMENT ON VIEW v_raport_service        IS 'Etapa 5 – cererile de service';

\echo '=== Exemplu: vânzările din ultimele 6 luni ==='
SELECT luna, nr_comenzi, venit_total, valoare_medie_comanda
FROM v_raport_vanzari_lunare ORDER BY luna DESC LIMIT 6;
