# Bocado

Diario de comidas, calorías y macros. Gratis, sin anuncios y sin suscripciones.
Funciona en el móvil (se instala como app) y en el PC, y puede sincronizar
ambos con una cuenta.

- Diario por comidas (desayuno, comida, cena, snacks) con calorías y macros frente a tu objetivo.
- Buscador de alimentos: básicos sin conexión + productos de [Open Food Facts](https://world.openfoodfacts.org).
- Escáner de código de barras con la cámara (o escribiendo el código).
- Alimentos propios, favoritos y recientes.
- Recetas con raciones y comidas guardadas; copiar una comida o el día de ayer.
- Peso, gráfica de evolución y calorías de los últimos 14 días.
- Objetivo calculado (Mifflin-St Jeor) o manual, con reparto de macros.
- Funciona sin conexión; copia de seguridad en JSON; modo oscuro.

## Usarlo en local

```bash
npm install
npm run dev        # http://localhost:5173
```

Desde el móvil en la misma wifi abre la dirección `Network` que muestra Vite.
Ojo: la cámara solo funciona con HTTPS (o en `localhost`), así que para escanear
desde el móvil usa la versión publicada (abajo) o escribe el código a mano.

## Publicarlo gratis (GitHub Pages)

1. Sube este repo a GitHub.
2. Settings › Pages › Source: **GitHub Actions**.
3. Cada push a `main` publica la app en `https://<usuario>.github.io/<repo>/`.
4. En el móvil abre esa dirección y elige «Añadir a pantalla de inicio» / «Instalar app».

## Misma cuenta en el móvil y el PC (opcional, gratis)

Sin cuenta, los datos se quedan en cada dispositivo. Para compartirlos:

1. Crea un proyecto gratis en [supabase.com](https://supabase.com).
2. SQL Editor › New query › pega `replica/schema.sql` › Run.
3. Authentication › Sign In / Providers › Email: si no quieres confirmar el email, desactiva «Confirm email».
   Si lo dejas activado, añade la dirección de tu app en Authentication › URL Configuration.
4. En la app: Ajustes › Cuenta › pega la **URL** y la clave **anon / publishable**
   (Project Settings › API). Nunca la `service_role`/`secret`.
5. Crea la cuenta en un dispositivo y entra con el mismo email en el otro.

También puedes fijar la conexión en la build con `VITE_SUPABASE_URL` y
`VITE_SUPABASE_ANON_KEY` (ver `.env.example`), y así solo hay que iniciar sesión.

La sincronización es «local primero»: todo se guarda en el dispositivo y se
sube/baja en segundo plano. Si editas lo mismo en dos sitios, gana el cambio
más reciente.

## Tests

```bash
npm test                 # unitarios (vitest)
npx playwright test      # flujos completos en móvil y escritorio
```

## Datos

Productos envasados: Open Food Facts, base de datos abierta (ODbL) hecha por
voluntarios; los valores pueden tener errores. Alimentos básicos: valores
aproximados de tablas públicas (USDA FoodData Central, BEDCA). Las calorías
sugeridas son orientativas, no consejo médico.

`replica/` contiene el análisis (recon, arquitectura, diseño, paridad) con el
que se construyó la app.
