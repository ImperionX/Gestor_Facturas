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
- Vista en tarjetas para celular.
- Vistas Inicio y Facturas, pendientes por mes, métodos de pago sugeridos y búsqueda por importe.

## Verificado

Importación del JSON, usuario de solo lectura, sin registro desde la app, instalación como PWA, modo offline, `scripts/` en el repositorio y nueva dirección de Netlify.

## Qué falta

### Etapa 1: sin cambiar la base
- [x] Aviso al abrir de facturas vencidas y por vencer.
- [x] Métodos de pago sugeridos en el formulario.
- [x] Búsqueda por importe (rango mínimo y máximo).

### Etapa 2: estadísticas
- [ ] Gastos mensuales y anuales, con comparación entre años.
- [ ] Promedio mensual y evolución del monto por servicio.

### Etapa 3: tabla `servicios`
- [ ] Ficha por proveedor: número de cliente, categoría, contacto, notas e historial.
- [ ] Categorías editables y `servicio_id` en `facturas`.

### Etapa 4: recurrencias
- [ ] Generar las facturas mensuales a partir de cada servicio.

### Más adelante
- [ ] Notificaciones push (Web Push y una función programada en Supabase).
- [ ] Documentos adjuntos (Supabase Storage privado).
- [ ] Tabla de pagos, si hacen falta pagos parciales.
- [ ] APK para Android y escritorio con Tauri 2.0.
