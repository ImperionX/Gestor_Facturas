# Gestor de Facturas (PWA -> Tauri 2.0)

Aplicación liviana para gestionar facturas, fechas de vencimiento, pagos realizados, montos pendientes y respaldos en JSON, pensada para arrancar como **PWA** (PC y Android) y migrar a **Tauri 2.0** con SQLite sin reescribir la interfaz.

## Estructura del proyecto

```text
gestor-facturas/
├── src/
│   ├── index.html      # Interfaz principal
│   ├── styles.css      # Estilos responsive (escritorio y móvil)
│   ├── db.js           # Capa de datos (IndexedDB hoy; SQLite al pasar a Tauri 2.0)
│   ├── app.js          # Lógica de UI, filtros, estados y exportación/importación
│   ├── manifest.json   # Metadatos PWA para instalación en Android/escritorio
│   └── sw.js           # Service Worker para caché y uso offline
└── icons/              # Íconos PNG (icon-192.png y icon-512.png)

Puesta en marcha (PWA)

    Colocá dos íconos cuadrados en icons/icon-192.png y icons/icon-512.png.

    Levantá un servidor HTTP local desde src/ (requerido por módulos ES y Service Worker):

Bash

cd gestor-facturas/src
python3 -m http.server 8080

    Abrí http://localhost:8080 en el navegador (o http://<IP-DE-TU-PC>:8080 en Android dentro de la misma red).

    Usá Instalar aplicación / Agregar a pantalla principal del navegador.

Respaldo y sincronización manual

    Exportar JSON: descarga facturas-YYYY-MM-DD.json con todos los registros.

    Importar JSON: fusiona registros desde un respaldo previo sin borrar los existentes (según reemplazar: false en app.js).

Roadmap a Tauri 2.0

    Mantener src/ desacoplado de la persistencia.

    Reemplazar la implementación interna de src/db.js por un adaptador sobre @tauri-apps/plugin-sql (SQLite) conservando los mismos métodos (obtenerFacturas, guardarFactura, marcarPagada, eliminarFactura, exportarJson, importarJson).

    Configurar frontendDist en Tauri apuntando a ../src y compilar objetivos de escritorio y Android.
