@echo off
REM ==================================================================
REM  TECHGUARD - Etapa 4: Performanta (dublu-click)
REM   1. adauga datele de volum (150.000 comenzi, 50.000 produse...)
REM   2. FARA indecsi: ruleaza testele EXPLAIN ANALYZE -> INAINTE.txt
REM   3. creeaza indecsii + view-ul materializat
REM   4. CU indecsi:  ruleaza din nou testele        -> DUPA.txt
REM  Parola se citeste din app\.env (DB_PASSWORD). Dureaza ~1-2 minute.
REM ==================================================================
chcp 65001 >nul
cd /d "%~dp0.."
set PGCLIENTENCODING=UTF8
set PSQL=A:\APLICATII\POSTGRESS\bin\psql.exe
set PGPASSWORD=
for /f "usebackq tokens=1,* delims==" %%a in ("app\.env") do if /i "%%a"=="DB_PASSWORD" set "PGPASSWORD=%%b"
if "%PGPASSWORD%"=="" set /p PGPASSWORD=Parola utilizatorului postgres: 
set DB=-h localhost -U postgres -d techguard

echo [1/4] Adaug datele de volum (~1 minut)...
cd database
"%PSQL%" %DB% -q -v ON_ERROR_STOP=1 -f 04_date_volum.sql > rezultat_date_volum.txt 2>&1
if errorlevel 1 ( type rezultat_date_volum.txt & echo [EROARE] la 04_date_volum.sql & pause & exit /b 1 )

echo [2/4] Sterg indecsii si masor INAINTE...
"%PSQL%" %DB% -q -f 05b_sterge_indecsi.sql >nul 2>&1
"%PSQL%" %DB% -f 06_teste_performanta.sql > rezultat_performanta_INAINTE.txt 2>&1

echo [3/4] Creez indecsii si view-ul materializat...
"%PSQL%" %DB% -v ON_ERROR_STOP=1 -f 05_indecsi.sql > rezultat_indecsi.txt 2>&1
if errorlevel 1 ( type rezultat_indecsi.txt & echo [EROARE] la 05_indecsi.sql & pause & exit /b 1 )

echo [4/4] Masor DUPA...
"%PSQL%" %DB% -f 06_teste_performanta.sql > rezultat_performanta_DUPA.txt 2>&1

echo.
echo ===== Timpii de executie: INAINTE =====
findstr /c:"########" /c:"Execution Time" rezultat_performanta_INAINTE.txt
echo.
echo ===== Timpii de executie: DUPA =====
findstr /c:"########" /c:"Execution Time" rezultat_performanta_DUPA.txt
set PGPASSWORD=
echo.
echo ===== GATA! Rezultatele complete: database\rezultat_performanta_*.txt =====
timeout /t 30
