# Gestor de Facturas (PWA -> Tauri 2.0)

Aplicación liviana para gestionar facturas, vencimientos y pagos, con respaldo en JSON. Funciona como **PWA** en PC y Android, con los datos en **Supabase**: una persona edita y la familia consulta.

## Qué hay

- Alta, edición, pago y borrado (con confirmación) de facturas.
- Totales de pendiente, pagado y vencidas sin pagar.
- Filtros por servicio, año, mes y estado, y botón **Ver todo**. La app abre en el mes actual.
- Las vencidas sin pagar aparecen aunque sean de otro período (respetan la búsqueda y el filtro de estado).
- Inicio de sesión con dos roles: editor y solo lectura.
- Sin conexión: muestra la última copia leída, en solo lectura.
- Exportar JSON (todos) e importar JSON (solo editor).

## Estructura del proyecto

```text
Gestor_Facturas/
├── src/                # Código fuente (editar acá)
│   ├── index.html      # Interfaz: ingreso, formulario, filtros y tabla
│   ├── styles.css      # Estilos responsive
│   ├── db.js           # Capa de datos: Supabase (REST y Auth) y copia offline
│   ├── app.js          # Lógica de interfaz
│   ├── manifest.json   # Metadatos PWA
│   └── sw.js           # Service Worker (network-first)
├── icons/              # icon.svg, icon-192.png, icon-512.png
├── docs/               # Lo que publica Netlify (lo genera sync-docs.sh)
├── scripts/
│   └── sync-docs.sh    # Copia src/ e icons/ a docs/ y commitea los cambios
├── COMANDOS.md         # Guía del flujo diario
├── LEEME.md / README.md
└── .gitignore
```

## Publicar cambios

Netlify despliega la rama `main` de `ImperionX/Gestor_Facturas` desde `docs/`.

```bash
git add src/
git commit -m "descripción del cambio"
git pushf origin main      # alias: sync-docs.sh + git push
```

Prueba local (después de `./scripts/sync-docs.sh`, que también commitea en `docs/`):

```bash
cd docs
python3 -m http.server 8080    # abrir http://localhost:8080
```

## Supabase

1. Crear el proyecto y ejecutar en **SQL Editor**, cambiando `TU_EMAIL` por el correo del editor (en minúsculas):

```sql
create table public.facturas (
  id text primary key,
  servicio text not null,
  categoria text not null default 'Servicios',
  periodo text not null,
  monto numeric not null check (monto >= 0),
  fecha_vencimiento date not null,
  fecha_pago date,
  metodo_pago text not null default '',
  notas text not null default ''
);

alter table public.facturas enable row level security;

revoke all on public.facturas from anon;
grant select, insert, update, delete on public.facturas to authenticated;

create policy "leer con sesion" on public.facturas
  for select to authenticated using (true);

create policy "solo yo edito" on public.facturas
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'TU_EMAIL')
  with check ((auth.jwt() ->> 'email') = 'TU_EMAIL');

create or replace function public.puede_editar() returns boolean
language sql stable
as $$ select coalesce((auth.jwt() ->> 'email') = 'TU_EMAIL', false) $$;
```

2. En **Authentication**, crear el usuario editor y el de la familia (con **Auto Confirm User**).
3. Desactivar **Allow new users to sign up**. Es obligatorio: cualquier usuario con sesión puede leer las facturas.
4. En `src/db.js` van la Project URL y la **publishable key**. La **secret key** nunca va en el código.

El plan gratuito pausa el proyecto tras una semana de inactividad; se reactiva desde el panel.

## Respaldo

- **Exportar JSON** descarga `facturas-YYYY-MM-DD.json`. Conviene hacerlo cada tanto.
- **Importar JSON** valida el archivo completo antes de escribir. Agrega las facturas nuevas y, previa confirmación, sobrescribe las que tengan el mismo `id`.

## Historial de cambios

- Publicación en Netlify (se descartó GitHub Actions por las demoras).
- Fechas en hora local en lugar de UTC.
- Service Worker network-first, para que las actualizaciones lleguen.
- Importación con validación y borrado con confirmación.
- Optimización del renderizado.
- Filtros de año, mes y servicio.
- Migración de IndexedDB a Supabase con acceso por usuario.

## Qué falta

### Verificar (versión con Supabase ya funcionando)

- [x] Desplegar y entrar con el usuario editor.
- [ ] Importar el JSON exportado de la versión anterior.
- [ ] Comprobar en otro dispositivo que el usuario de familia solo pueda ver.
- [ ] Confirmar que el registro de usuarios nuevos esté desactivado.
- [ ] Probar la instalación como PWA y el modo offline en el Samsung Galaxy A04.

### Antes de compartir con la familia

- [ ] Cambiar el subdominio `dashing-panda-344786.netlify.app` por uno fácil de recordar.
- [ ] Confirmar que `scripts/` esté subido al repositorio.

### Más adelante

- [ ] APK para Android (TWA / Bubblewrap o Capacitor).
- [ ] Escritorio con Tauri 2.0: apuntar `frontendDist` a `../src`. Como los datos ya están en Supabase, SQLite queda como opción para uso local; en ese caso, adaptar `db.js` conservando sus métodos.
- [ ] Facturas recurrentes mensuales y recordatorios.
