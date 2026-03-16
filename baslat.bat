@echo off
title StreamFlix Baslatici
color 0A

echo ===================================================
echo       StreamFlix Otomatik Baslatma Sistemi
echo ===================================================
echo.

:: 1. KLASOR KONTROLU
if not exist "package.json" (
    color 0C
    echo HATA: Bu dosyayi projenin ANA KLASORUNDE calistirmalisin!
    echo Yaninda package.json ve app.py dosyalari olmak zorundadir.
    pause
    exit /b
)

:: 2. BUILD ISLEMI
echo [1/2] React arayuzu derleniyor (npm run build)...
call npm run build

if %errorlevel% neq 0 (
    color 0C
    echo.
    echo HATA OLUŞTU: NPM Build islemi basarisiz oldu veya Node.js yuklu degil!
    echo Lutfen yukaridaki hata mesajini kontrol edin.
    pause
    exit /b %errorlevel%
)

echo.
echo Build basarili! 
echo.

:: 3. PYTHON SUNUCUSU
echo [2/2] Python Sunucusu baslatiliyor (python app.py)...
echo.
python app.py

:: Eger python cokup kapanirsa pencere acik kalsin diye
echo.
color 0C
echo SUNUCU DURDU VEYA HATA VERDI!
pause