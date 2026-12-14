@echo off
REM ==================================================================
REM  TECHGUARD - porneste serverul PostgreSQL (dublu-click)
REM  1. cauta serviciul Windows "postgresql..." si il porneste
REM     (Windows cere confirmare de administrator - apasa "Da")
REM  2. daca nu exista serviciu, porneste PostgreSQL direct cu pg_ctl
REM ==================================================================
chcp 65001 >nul
set "PGBIN=A:\APLICATII\POSTGRESS\bin"
set "PGDATA=A:\APLICATII\POSTGRESS\data"
set "SVC="

for /f "tokens=2 delims=:" %%s in ('sc query state^= all ^| findstr /i /r "SERVICE_NAME:.*postgres"') do set "SVC=%%s"
set "SVC=%SVC: =%"

if not "%SVC%"=="" (
    sc query "%SVC%" | find "RUNNING" >nul && (
        echo PostgreSQL ruleaza deja ^(serviciul %SVC%^).
        goto verifica
    )
    echo Pornesc serviciul %SVC% ... ^(confirma cu "Da" in fereastra Windows^)
    powershell -NoProfile -Command "Start-Process sc.exe -ArgumentList 'start','%SVC%' -Verb RunAs -Wait"
    timeout /t 4 >nul
    goto verifica
)

echo Nu am gasit serviciul Windows. Pornesc PostgreSQL direct din %PGDATA% ...
"%PGBIN%\pg_ctl.exe" -D "%PGDATA%" -l "%PGDATA%\pornire.log" start
timeout /t 4 >nul

:verifica
echo.
"%PGBIN%\pg_isready.exe" -h localhost -p 5432
if errorlevel 1 (
    echo [EROARE] PostgreSQL nu raspunde. Fa o captura acestei ferestre.
) else (
    echo ===== Baza de date este pornita. =====
)
echo.
timeout /t 15
