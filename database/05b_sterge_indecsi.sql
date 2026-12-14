-- =====================================================================
--  TECHGUARD – Etapa 4: șterge indecșii și view-ul materializat creați în
--  05_indecsi.sql – baza revine la starea „ÎNAINTE de optimizare”.
--  Util la susținere: rulezi 06_teste_performanta.sql fără indecși,
--  apoi 05_indecsi.sql și din nou testele, și compari timpii.
-- =====================================================================
SET client_encoding = 'UTF8';

DROP MATERIALIZED VIEW IF EXISTS mv_vanzari_produse;

DO $$
DECLARE r RECORD;
BEGIN
  -- toți indecșii al căror nume începe cu „idx_” (cei automați ai PK/UNIQUE rămân)
  FOR r IN SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'idx\_%' LOOP
    EXECUTE format('DROP INDEX IF EXISTS %I', r.indexname);
  END LOOP;
END $$;

ANALYZE;
