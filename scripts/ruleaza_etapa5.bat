@echo off
REM ==================================================================
REM  TECHGUARD - Etapa 5: creeaza view-urile pentru rapoarte (dublu-click)
REM  Parola se citeste din app\.env (DB_PASSWORD).
REM ==================================================================
chcp 65001 >nul
cd /d "%~dp0.."
set PGCLIENTENCODING=UTF8
set PSQL=A:\APLICATII\POSTGRESS\bin\psql.exe
set PGPASSWORD=
for /f "usebackq tokens=1,* delims==" %%a in ("app\.env") do if /i "%%a"=="DB_PASSWORD" set "PGPASSWORD=%%b"
if "%PGPASSWORD%"=="" set /p PGPASSWORD=Parola utilizatorului postgres: 

"%PSQL%" -h localhost -U postgres -d techguard -v ON_ERROR_STOP=1 -f database\07_rapoarte.sql > database\rezultat_rapoarte.txt 2>&1
if errorlevel 1 ( type database\rezultat_rapoarte.txt & echo [EROARE] la 07_rapoarte.sql & pause & exit /b 1 )
type database\rezultat_rapoarte.txt
set PGPASSWORD=
echo.
echo ===== GATA! View-urile pentru rapoarte sunt create. =====
timeout /t 15
