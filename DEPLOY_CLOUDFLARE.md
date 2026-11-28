# Deploy 100% Gratis en Cloudflare (Workers + D1 + Pages)

Esta guía despliega todo **Lörien Cerámica** en Cloudflare (plan gratuito, sin Render, sin cold start, sin filesystem local):
- **Frontend**: Cloudflare Pages (`https://lorien.pages.dev`)
- **Backend API**: Cloudflare Worker (`worker/` -> `https://lorien-api.<tu-subdominio>.workers.dev`)
- **Base de datos**: Cloudflare D1 (SQLite administrado en el edge)

---

## Paso 1: Instalar dependencias del Worker e iniciar sesión en Cloudflare

Abrí PowerShell en la carpeta raíz del proyecto (`Lorien`):

```powershell
cd worker
npm install
npx wrangler login
```

Se abrirá el navegador para autorizar Wrangler con tu cuenta gratuita de Cloudflare.

---

## Paso 2: Crear la base de datos D1

Ejecutá:

```powershell
npx wrangler d1 create lorien-db
```

Wrangler te imprimirá un bloque como este:

```toml
[[d1_databases]]
binding = "DB"
database_name = "lorien-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Copiá ese `database_id` y pegalo en `worker/wrangler.toml` reemplazando `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

---

## Paso 3: Cargar el schema y los datos iniciales en D1 (remoto)

Desde la carpeta `worker/`:

```powershell
npx wrangler d1 execute lorien-db --remote --file=./migrations/0001_schema.sql
npx wrangler d1 execute lorien-db --remote --file=./migrations/0002_seed.sql
```

Esto crea todas las tablas (talleres, fechas, inscripciones, celebraciones, configuración dinámica de celebraciones, portal de alumnas e imágenes subidas) y carga los talleres, el Alquiler de Horno y las cuentas demo (`julieta.pereyra@gmail.com` / `ceramica2026`).

---

## Paso 4: Deployar el Cloudflare Worker

Desde la carpeta `worker/`:

```powershell
npx wrangler deploy
```

Al terminar, Wrangler te mostrará la URL pública de tu API, por ejemplo:
```
https://lorien-api.<tu-subdominio>.workers.dev
```

Podés comprobar al instante que responde entrando a:
`https://lorien-api.<tu-subdominio>.workers.dev/api/health`
y
`https://lorien-api.<tu-subdominio>.workers.dev/api/courses`

> **Opcional (seguridad recomendada):** Si más adelante querés cambiar la clave del Panel Admin (`lorien2026`) o la firma de tokens sin exponerlas en `wrangler.toml`, corré:
> ```powershell
> npx wrangler secret put ADMIN_PASSWORD
> npx wrangler secret put LORIEN_TOKEN_SECRET
> ```

---

## Paso 5: Configurar `VITE_API_URL` en Cloudflare Pages

1. Entrá al **Cloudflare Dashboard** → **Workers & Pages** → tu proyecto **lorien** (`lorien.pages.dev`).
2. Andá a **Settings** → **Environment variables** (o *Variables and Secrets*).
3. Agregá la variable para **Production** (y opcionalmente **Preview**):
   - **Variable name**: `VITE_API_URL`
   - **Value**: `https://lorien-api.<tu-subdominio>.workers.dev` *(sin barra `/` al final)*
4. Verificá en **Settings** → **Builds & deployments**:
   - **Root directory**: `/` *(o `client` si tu build corre directo en `client`)*
   - **Build command**: `npm --prefix client install && npm run build` *(si Root es `/`)* o `npm run build` *(si Root es `client`)*
   - **Build output directory**: `client/dist` *(si Root es `/`)* o `dist` *(si Root es `client`)*
5. Andá a **Deployments** y tocá **Retry deployment** (o hacé `git push origin main`) para que Vite compile con la nueva `VITE_API_URL`.

---

## Verificación final en `https://lorien.pages.dev`

- Entrá a `https://lorien.pages.dev`: deberían cargarse al instante los talleres, el Alquiler de Horno y los cupos reales.
- Entrá a `https://lorien.pages.dev/admin` e iniciá sesión con **`lorien2026`**: podés crear, editar y eliminar talleres, fechas, celebraciones y configuraciones.
- Entrá a `https://lorien.pages.dev/portal-alumnas` y probá con `julieta.pereyra@gmail.com` / `ceramica2026`.

---

## Desarrollo local con Workers + D1 (sin necesitar `server/`)

```powershell
# 1. Inicializar D1 local (una sola vez)
cd worker
npm run db:init:local

# 2. Levantar Worker local en http://localhost:8787
npm run dev
```

Y en otra terminal desde `client/`:
```powershell
$env:VITE_API_URL="http://localhost:8787"; npm run dev
```
