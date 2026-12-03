@echo off
REM Menjalankan SIM Sarpras di komputer server sekolah (Windows)
cd /d %~dp0
if not exist node_modules (
  echo Memasang dependensi pertama kali...
  call npm install
)
if not exist dist\index.html (
  echo Membangun aplikasi...
  call npm run build
)
if not exist dist-server\index.cjs (
  call npm run build:server
)
echo.
echo Membuka SIM Sarpras... (jangan tutup jendela ini)
node dist-server\index.cjs
pause
