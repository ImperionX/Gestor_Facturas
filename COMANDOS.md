# Guía rápida de comandos — Gestor_Facturas

## 1. Flujo diario (cambios en `src/` o `icons/` → Netlify)
- `git status`: muestra qué archivos modificaste, agregaste o tenés sin seguimiento antes de comprometer cambios.
- `git add src/ icons/`: pasa al staging area los cambios hechos en el código fuente y los íconos.
- `git commit -m "feat: descripción corta"`: guarda una instantánea local de esos cambios en el historial de Git.
- `git pushf origin main`: ejecuta tu alias local (`./scripts/sync-docs.sh` para copiar `src/` e `icons/` a `docs/` y commitear si hubo diferencias) y luego envía `main` a GitHub; Netlify toma el cambio desde `docs/`.

## 2. Verificación y control del repo
- `git config --get alias.pushf`: confirma que el alias `pushf` está registrado y apunta al script esperado.
- `ls -l scripts/sync-docs.sh`: verifica que el script de sincronización exista y tenga permiso de ejecución (`x`).
- `git log -n 5 --oneline`: lista los últimos 5 commits con su hash corto para revisar el orden del historial.
- `git diff --stat HEAD~1 -- src/ docs/`: resume qué archivos cambiaron entre `src/` y `docs/` respecto al commit anterior.

## 3. Pruebas locales (PWA sin esperar a la nube)
- `python3 -m http.server 8080`: levanta un servidor HTTP local desde `~/Gestor_Facturas` para abrir `http://localhost:8080/src/` y probar la app con su ruta de íconos intacta.

## 4. Sincronización manual y recuperación
- `./scripts/sync-docs.sh`: copia `src/` e `icons/` a `docs/` y commitea si detecta cambios (útil si querés sincronizar sin hacer `push`).
- `git restore <archivo>`: descarta cambios locales no confirmados en un archivo concreto.
- `git pull origin main`: trae a tu copia local los commits nuevos que existan en el remoto `main`.
