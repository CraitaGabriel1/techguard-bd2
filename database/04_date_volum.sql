-- =====================================================================
--  TECHGUARD – Etapa 4: Performanță
--  Fișier: 04_date_volum.sql  →  DATE DE VOLUM pentru testele de performanță
--
--  Cu 37 de produse și 10 comenzi orice interogare e rapidă, așa că nu se
--  vede efectul indecșilor. Scriptul adaugă un volum realist de date:
--     •   5.000 clienți
--     •  50.000 produse ARHIVATE (activ = FALSE – nu apar în magazin,
--                dar tabelul devine mare, ca la un magazin real cu istoric)
--     • 150.000 comenzi din 2025–2026, cu ~350.000 de rânduri în detalii
--     • mișcările de stoc corespunzătoare (ieșiri + recepții lunare)
--     •   3.000 cereri de service
--
--  Toate datele de volum sunt marcate, ca să poată fi șterse ușor:
--     emailuri  ...@volum.techguard.ro, coduri  VOL-..., comenzi  TG-V-...
--  Ștergere: database/04b_sterge_date_volum.sql
--
--  Rulare: psql -U postgres -d techguard -f 04_date_volum.sql   (~1 minut)
-- =====================================================================
SET client_encoding = 'UTF8';
\timing on
SELECT setseed(0.42);          -- aceleași date „aleatoare” la fiecare rulare

-- Ștergem eventualele date de volum dintr-o rulare anterioară
\i 04b_sterge_date_volum.sql

BEGIN;

-- ---------------------------------------------------------------------
-- 1. CLIENȚI (5.000) – aceeași parolă ca la conturile de test: Parola123!
-- ---------------------------------------------------------------------
INSERT INTO utilizatori (id_rol, nume, prenume, email, parola_hash, telefon, adresa, oras, judet, data_inregistrare)
SELECT 1,
       (ARRAY['Popescu','Ionescu','Popa','Stan','Dumitru','Stoica','Gheorghe','Matei','Ciobanu','Rusu','Munteanu','Lungu'])[1 + (n % 12)],
       (ARRAY['Andrei','Maria','Alexandru','Elena','Mihai','Ioana','Stefan','Ana','Vlad','Bianca','Radu','Diana','Cristian'])[1 + (n % 13)],
       'client' || n || '@volum.techguard.ro',
       '$2b$10$VI2i94OmcLwhA97Qn/7SmewZqs6/axa7CZJMfrn4QMTWTDb6/njW.',
       '07' || LPAD((10000000 + n)::text, 8, '0'),
       'Str. Exemplu nr. ' || (n % 200 + 1),
       o.oras, o.judet,
       TIMESTAMP '2025-01-01' + random() * INTERVAL '700 days'
FROM generate_series(1, 5000) AS n
CROSS JOIN LATERAL (
  SELECT (ARRAY['Galați','București','Iași','Cluj-Napoca','Constanța','Brăila','Brașov','Timișoara','Craiova','Ploiești'])[1 + (n % 10)] AS oras,
         (ARRAY['Galați','București','Iași','Cluj','Constanța','Brăila','Brașov','Timiș','Dolj','Prahova'])[1 + (n % 10)] AS judet
) o;

-- ---------------------------------------------------------------------
-- 2. PRODUSE ARHIVATE (50.000) – modele vechi, scoase din vânzare
--    Se repartizează pe subcategoriile și mărcile existente.
-- ---------------------------------------------------------------------
INSERT INTO produse (id_categorie, id_marca, cod_produs, nume, descriere, pret, stoc, garantie_luni, specificatii, activ, data_adaugare)
SELECT sc.id_categorie, mc.id_marca,
       'VOL-' || LPAD(n::text, 6, '0'),
       sc.nume || ' ' || mc.nume || ' model ' || (ARRAY['Pro','Max','Ultra','Lite','Gaming','Plus','X','SE'])[1 + (n % 8)] || ' ' || (1000 + n % 9000),
       'Model arhivat (date de volum pentru testele de performanță).',
       ROUND((50 + random() * 6000)::numeric, 2),
       0, 24,
       jsonb_build_object('generatie', 2018 + n % 7),
       FALSE,
       TIMESTAMP '2019-01-01' + random() * INTERVAL '2000 days'
FROM generate_series(1, 50000) AS n
CROSS JOIN LATERAL (SELECT id_categorie, nume FROM categorii WHERE id_parinte IS NOT NULL
                    ORDER BY id_categorie OFFSET (n % 23) LIMIT 1) sc
CROSS JOIN LATERAL (SELECT id_marca, nume FROM marci ORDER BY id_marca OFFSET (n % 23) LIMIT 1) mc;

-- ---------------------------------------------------------------------
-- 3. COMENZI (150.000) – plasate între 01.01.2025 și 10.12.2026
--    Majoritatea livrate; ~6% anulate. Produsele vândute sunt cele 36
--    produse active ale magazinului (ca să existe statistici reale).
-- ---------------------------------------------------------------------
CREATE TEMP TABLE tmp_clienti AS
  SELECT id_utilizator, adresa, oras, judet, telefon, ROW_NUMBER() OVER (ORDER BY id_utilizator) AS rn
  FROM utilizatori WHERE email LIKE '%@volum.techguard.ro';
CREATE TEMP TABLE tmp_produse AS
  SELECT id_produs, pret, ROW_NUMBER() OVER (ORDER BY id_produs) AS rn
  FROM produse WHERE activ;

INSERT INTO comenzi (id_utilizator, numar_comanda, data_comanda, status, metoda_plata, cost_transport, total,
                     adresa_livrare, oras_livrare, judet_livrare, telefon_contact)
SELECT c.id_utilizator,
       'TG-V-' || LPAD(d.n::text, 6, '0'),
       d.data_comanda,
       CASE WHEN d.r < 0.06 THEN 'anulata'
            WHEN d.data_comanda > TIMESTAMP '2026-12-08' THEN (ARRAY['plasata','procesata','expediata'])[1 + (d.n % 3)]
            ELSE 'livrata' END,
       (ARRAY['card','card','ramburs','transfer'])[1 + (d.n % 4)],
       0, 0,
       c.adresa, c.oras, c.judet, c.telefon
-- Valorile aleatoare se generează într-o subinterogare, câte una pentru fiecare n
-- (un LATERAL care nu depinde de n s-ar calcula o singură dată!)
-- sqrt(random()) → mai multe comenzi spre finalul perioadei (magazin în creștere)
FROM (SELECT n, random() AS r,
             TIMESTAMP '2025-01-01' + (sqrt(random()) * 708) * INTERVAL '1 day'
               + (random() * 14 + 8) * INTERVAL '1 hour' AS data_comanda
      FROM generate_series(1, 150000) AS n) d
JOIN tmp_clienti c ON c.rn = 1 + (d.n * 7919) % 5000;

-- Detaliile: 1–4 produse diferite pe comandă, la prețul de atunci (±10%)
INSERT INTO detalii_comanda (id_comanda, id_produs, cantitate, pret_unitar)
SELECT co.id_comanda, p.id_produs,
       CASE WHEN random() < 0.85 THEN 1 ELSE 2 END,
       ROUND(p.pret * (0.9 + random() * 0.2)::numeric, 2)
FROM comenzi co
CROSS JOIN LATERAL (
  SELECT DISTINCT 1 + ((co.id_comanda * 31 + k * 17 + (k * co.id_comanda) % 11) % (SELECT COUNT(*) FROM tmp_produse)) AS rn
  FROM generate_series(1, 1 + (co.id_comanda % 4)) AS k
) alese
JOIN tmp_produse p ON p.rn = alese.rn
WHERE co.numar_comanda LIKE 'TG-V-%';

-- Totalul fiecărei comenzi + transport gratuit peste 500 lei
UPDATE comenzi co
SET cost_transport = CASE WHEN s.suma >= 500 THEN 0 ELSE 19.99 END,
    total          = s.suma + CASE WHEN s.suma >= 500 THEN 0 ELSE 19.99 END
FROM (SELECT id_comanda, SUM(cantitate * pret_unitar) AS suma FROM detalii_comanda GROUP BY id_comanda) s
WHERE s.id_comanda = co.id_comanda AND co.numar_comanda LIKE 'TG-V-%';

-- ---------------------------------------------------------------------
-- 4. MIȘCĂRI DE STOC – o ieșire pentru fiecare produs vândut (comenzi
--    neanulate) + câte o recepție lunară cu aceeași cantitate, astfel
--    încât stocul curent al produselor să rămână neschimbat.
-- ---------------------------------------------------------------------
INSERT INTO miscari_stoc (id_produs, id_comanda, tip_miscare, cantitate, motiv, data_miscare)
SELECT d.id_produs, d.id_comanda, 'iesire', -d.cantitate, 'Vânzare (date de volum)', co.data_comanda
FROM detalii_comanda d JOIN comenzi co ON co.id_comanda = d.id_comanda
WHERE co.numar_comanda LIKE 'TG-V-%' AND co.status <> 'anulata';

INSERT INTO miscari_stoc (id_produs, id_utilizator, tip_miscare, cantitate, motiv, data_miscare)
SELECT d.id_produs, 2, 'intrare', SUM(d.cantitate),
       'Recepție lunară furnizor (date de volum)', date_trunc('month', co.data_comanda)
FROM detalii_comanda d JOIN comenzi co ON co.id_comanda = d.id_comanda
WHERE co.numar_comanda LIKE 'TG-V-%' AND co.status <> 'anulata'
GROUP BY d.id_produs, date_trunc('month', co.data_comanda);

-- ---------------------------------------------------------------------
-- 5. CERERI DE SERVICE (3.000) – toate predate clientului
-- ---------------------------------------------------------------------
INSERT INTO cereri_service (numar_cerere, id_client, id_angajat, id_serviciu, tip_dispozitiv, marca_dispozitiv,
                            model_dispozitiv, descriere_problema, status, cost_estimat, cost_final, data_cerere, data_finalizare)
SELECT 'SRV-V-' || LPAD(n::text, 5, '0'),
       c.id_utilizator,
       (ARRAY[2, 3])[1 + n % 2],
       s.id_serviciu,
       (ARRAY['calculator','laptop','consola','periferic'])[1 + n % 4],
       (ARRAY['ASUS','Lenovo','Sony','Microsoft','HP','Acer','Logitech'])[1 + n % 7],
       'Model ' || (100 + n % 900),
       'Cerere generată pentru testele de volum.',
       'predata',
       s.pret_estimativ, ROUND(s.pret_estimativ * (0.8 + random() * 0.5)::numeric, 2),
       TIMESTAMP '2025-01-05' + (n * 0.23) * INTERVAL '1 day',
       TIMESTAMP '2025-01-05' + (n * 0.23 + 1 + n % 6) * INTERVAL '1 day'
FROM generate_series(1, 3000) AS n
JOIN tmp_clienti c ON c.rn = 1 + (n * 104729) % 5000
CROSS JOIN LATERAL (SELECT id_serviciu, COALESCE(pret_estimativ, 150) AS pret_estimativ FROM servicii
                    ORDER BY id_serviciu OFFSET (n % (SELECT COUNT(*) FROM servicii)) LIMIT 1) s;

COMMIT;

-- Actualizăm statisticile folosite de planificatorul de interogări
ANALYZE;

\echo '=== Date de volum adăugate. Numărul de rânduri: ==='
SELECT 'utilizatori' AS tabel, COUNT(*) AS randuri FROM utilizatori
UNION ALL SELECT 'produse',         COUNT(*) FROM produse
UNION ALL SELECT 'comenzi',         COUNT(*) FROM comenzi
UNION ALL SELECT 'detalii_comanda', COUNT(*) FROM detalii_comanda
UNION ALL SELECT 'miscari_stoc',    COUNT(*) FROM miscari_stoc
UNION ALL SELECT 'cereri_service',  COUNT(*) FROM cereri_service;
