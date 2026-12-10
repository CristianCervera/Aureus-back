# Despliegue gratuito: Render + Neon

Arquitectura: **un único servicio web gratuito en Render** (Frankfurt) que sirve la API y el front Angular desde la
misma URL, y **PostgreSQL gratuito en Neon** (Frankfurt). Así la cookie de sesión es de primera parte y no hace falta proxy.

| Pieza | Plan | Límites relevantes |
|---|---|---|
| Render web service | Free | 750 h/mes, 512 MB RAM, se duerme tras 15 min sin tráfico (el primer acceso tarda ~1 min) |
| Neon Postgres | Free | 1 GB de almacenamiento, 100 CU-h/mes, se suspende sola cuando no se usa (arranca en < 1 s); **no caduca** |

> No uses el Postgres gratuito de Render: se borra a los 30 días.

## 1. Base de datos en Neon
1. Crea cuenta en https://neon.com (sin tarjeta) → **New project** → región **AWS Europe Central 1 (Frankfurt)**, Postgres 16+.
2. En **Connect**, copia la *connection string* (la "pooled" sirve). Tiene esta forma:
   `postgresql://usuario:contraseña@ep-xxxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`

## 2. Servicio en Render
1. Crea cuenta en https://render.com con tu GitHub.
2. **New → Blueprint** → elige el repo `aureus-back` (rama `claude/sleepy-hypatia-osphtt`). Render lee `render.yaml`.
3. Te pedirá los valores marcados como secretos:
   - `DATABASE_URL`: la cadena de Neon.
   - `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD`: tu cuenta de superadmin (12+ caracteres, mayúscula, minúscula, número y símbolo).
   - `CORS_ORIGINS`: pon de momento `https://aureus.onrender.com`; lo corriges en el paso 4 si Render te asigna otra URL.
   - Las claves (`DATA_ENCRYPTION_KEY`, `HMAC_KEY`, `PASSWORD_PEPPER`, `JWT_ACCESS_SECRET`) las genera Render solo.
4. Cuando termine el primer despliegue, mira la URL del servicio (p. ej. `https://aureus-ab12.onrender.com`).
   Si no coincide, cambia `CORS_ORIGINS` a esa URL exacta en **Environment** y guarda (redepliega solo).
5. Entra en la URL, inicia sesión como superadmin y **activa el 2FA** en Ajustes (obligatorio para administrar).
6. Borra `SUPERADMIN_PASSWORD` en **Environment**.

## 3. ¡Guarda las claves!
Copia `DATA_ENCRYPTION_KEY`, `HMAC_KEY` y `PASSWORD_PEPPER` de Render a un gestor de contraseñas.
**Si se pierden, todos los movimientos cifrados y las contraseñas quedan inservibles** y no hay forma de recuperarlos.
No las cambies nunca una vez haya usuarios.

## 4. Despliegues automáticos
- Push al repo **aureus-back** → Render redepliega solo.
- Push al repo **aureus** (front): en Render → *Settings* → **Deploy Hook**, copia la URL y guárdala en GitHub
  (repo `aureus` → Settings → Secrets → Actions) como `RENDER_DEPLOY_HOOK`. El workflow `.github/workflows/deploy.yml`
  compila el front y dispara el redespliegue.

## 5. (Opcional) Evitar que se duerma
El plan gratuito se duerme tras 15 min sin visitas. Para que responda siempre al instante, crea un aviso gratuito en
https://cron-job.org que haga `GET https://TU-URL.onrender.com/api/health` cada 10 minutos. Un solo servicio despierto
todo el mes consume ~744 h de las 750 h gratuitas, así que solo funciona con **un** servicio gratuito en tu cuenta.

## Dominio propio (opcional)
Render → *Settings* → **Custom Domains** (gratis, con HTTPS automático). Después actualiza `CORS_ORIGINS`.
