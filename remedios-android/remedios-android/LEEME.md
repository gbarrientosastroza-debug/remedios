# Recordatorio de remedios para Android

App independiente (sin internet ni cuenta). Programa alarmas del sistema Android,
así que suenan aunque la app esté cerrada o el teléfono bloqueado. Respeta el
horario de silencio: dentro de ese horario llega un aviso sin sonido, y si el
remedio sigue pendiente cuando termina el silencio, suena la alarma.

Los remedios se guardan en el teléfono. Si desinstalas la app, se pierden.
Los remedios que guardaste en la versión web no pasan a esta app: hay que
agregarlos de nuevo.

## Forma más fácil: compilar en GitHub (sin instalar nada)

1. Crea una cuenta en github.com y un repositorio nuevo (puede ser privado).
2. Sube el contenido de esta carpeta (botón "Add file > Upload files").
   Debe quedar la carpeta oculta `.github`; si tu sistema no la muestra,
   arrástrala igual o crea el archivo `.github/workflows/build-apk.yml` a mano.
3. Entra a la pestaña "Actions", elige "Compilar APK" y pulsa "Run workflow".
4. Cuando termine (unos 5 minutos), abre la ejecución y descarga
   "recordatorio-remedios-apk" desde "Artifacts". Dentro viene `app-debug.apk`.
5. Pasa el archivo al teléfono, ábrelo y acepta "instalar apps desconocidas".

## Compilar en tu computador

Necesitas Node 22 o superior, Java 21 y Android Studio (o solo el SDK de Android).

    npm install
    npx cap add android
    npx cap sync android
    cd android
    ./gradlew assembleDebug

La APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`.
Cada vez que cambies algo en `www/`, repite `npx cap sync android`.

## Primer uso en el teléfono

1. Abre la app y pulsa "Activar alarmas". Permite las notificaciones.
2. Android abrirá "Alarmas y recordatorios": activa el permiso para la app.
3. En Ajustes > Batería de la app, elige "Sin restricciones" para que
   ningún ahorro de batería retrase las alarmas.
4. Agrega un remedio con una hora cercana y comprueba que suena.
5. Revisa que el teléfono no esté en modo "No molestar" o silenciado: ese modo
   puede callar la alarma aunque la app la dispare bien.

Cada remedio avisa a la hora y se repite a los 5, 10 y 20 minutos si no
registras la toma. Al tocar "Ya lo tomé" se reprograma la siguiente alarma.
