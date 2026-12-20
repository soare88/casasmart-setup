@echo off
setlocal
cd /d "%~dp0"
echo Recuperare parola CasaSmart - pastreaza datele gospodariei.
echo Este necesar accesul Vercel la proiectul casasmart-setup.
call vercel.cmd whoami --non-interactive >nul 2>&1
if errorlevel 1 (
  call vercel.cmd login
  if errorlevel 1 goto failed
)
call vercel.cmd project inspect casasmart-setup --scope soaresoare88-3085s-projects --non-interactive
if errorlevel 1 goto failed
echo Verifica proiectul afisat. Urmeaza confirmarea si introducerea parolei noi.
call vercel.cmd env run -e production --project casasmart-setup --scope soaresoare88-3085s-projects -- node scripts/reset-password-admin.mjs
if errorlevel 1 goto failed
echo Gata. Te poti autentifica in CasaSmart cu parola noua.
pause
exit /b 0
:failed
echo Operatiunea nu s-a finalizat. Verifica accesul Vercel la proiect.
pause
exit /b 1
