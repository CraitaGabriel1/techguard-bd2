-- =====================================================================
--  TECHGUARD – Etapa 4: șterge DATELE DE VOLUM (revine la datele de test)
--  Fișier: 04b_sterge_date_volum.sql
--  Ordinea respectă cheile străine (întâi rândurile care fac referire).
-- =====================================================================
SET client_encoding = 'UTF8';

BEGIN;
-- Ștergem în ordinea corectă (copii → părinți), deci verificarea cheilor străine
-- rând cu rând nu e necesară. O oprim temporar: fără indecși pe coloanele FK
-- (înainte de 05_indecsi.sql), verificarea ar face câte un Seq Scan pentru
-- FIECARE rând șters (peste 10 minute pentru 150.000 de comenzi!).
SET LOCAL session_replication_role = replica;
DELETE FROM istoric_service WHERE id_cerere IN (SELECT id_cerere FROM cereri_service WHERE numar_cerere LIKE 'SRV-V-%');
DELETE FROM cereri_service  WHERE numar_cerere LIKE 'SRV-V-%';
DELETE FROM miscari_stoc    WHERE motiv IN ('Vânzare (date de volum)', 'Recepție lunară furnizor (date de volum)');
DELETE FROM miscari_stoc    WHERE id_comanda IN (SELECT id_comanda FROM comenzi WHERE numar_comanda LIKE 'TG-V-%');
DELETE FROM detalii_comanda WHERE id_comanda IN (SELECT id_comanda FROM comenzi WHERE numar_comanda LIKE 'TG-V-%');
DELETE FROM comenzi         WHERE numar_comanda LIKE 'TG-V-%';
DELETE FROM cos_produse     WHERE id_produs IN (SELECT id_produs FROM produse WHERE cod_produs LIKE 'VOL-%');
DELETE FROM miscari_stoc    WHERE id_produs IN (SELECT id_produs FROM produse WHERE cod_produs LIKE 'VOL-%');
DELETE FROM produse         WHERE cod_produs LIKE 'VOL-%';
DELETE FROM utilizatori     WHERE email LIKE '%@volum.techguard.ro';
COMMIT;
