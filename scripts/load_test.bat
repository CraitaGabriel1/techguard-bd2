@echo off
REM ==================================================================
REM  TECHGUARD - Etapa 4: TEST DE INCARCARE (load test)
REM  Site-ul trebuie sa fie pornit (scripts\porneste_site.bat).
REM  Rezultatul: docs\Etapa4\load_test_laptop.md
REM ==================================================================
chcp 65001 >nul
cd /d "%~dp0..\app"
call npm install --no-audit --no-fund >nul 2>&1
node tests\load_test.js laptop
timeout /t 30
