# Product Requirements Document (PRD): ONE PERCENT (v2.0 - AstroJS Edition)

* **Título del Proyecto:** One Percent ($1\%$)
* **Género:** Action-Incremental / Speedrun Roguelite Clicker
* **Stack Tecnológico Principal:** AstroJS (SSR + Islas Interactivas), TypeScript, HTML5 Canvas 2D, TailwindCSS y SQLite (Modo WAL).
* **Plataformas Objetivo:** 
  * **Fase 1:** Web (Desktop y Mobile-First Browser).
  * **Fase 2:** Android / iOS (vía Capacitor / Tauri Mobile) y PC Steam (vía Tauri / Electron).
* **Objetivo del Jugador:** Destruir el Cubo Final (**Nivel $300$** en Modo Sprint o **Nivel $1000$** en Modo Completo) en el menor tiempo posible para clasificar en el *Leaderboard* Global o en Salas Privadas de amigos.

---

## 1. Visión General y Regla de Oro

**One Percent** es un videojuego incremental competitivo de ritmo rápido diseñado para partidas cortas (*speedruns*), piques entre amigos mediante enlaces compartidos y optimización matemática.

### La Regla del $1\%$
Absolutamente toda la progresión del juego se rige por incrementos del $1\%$:
1. Cada nivel incrementa la vida del cubo en un $+1\%$ compuesto ($\times 1.01$).
2. Cada nivel incrementa el valor base de las monedas en un $+1\%$ compuesto ($\times 1.01$).
3. Cada mejora comprada incrementa su estadística asociada en un $1\%$ (aditivo $+1\%$ para probabilidades o multiplicativo $\times 1.01$ para magnitudes) y su precio sube un $+1\%$ ($\times 1.01$).
4. Ninguna probabilidad tiene un tope artificial del $100\%$: superar el $100\%$ activa mecánicas de **Desbordamiento (*Overflow*)** que garantizan múltiples monedas por golpe o escalan los golpes críticos a categorías superiores.

---

## 2. Modos de Juego: "Sprint (Reducida)" vs. "Maratón (Completa)"

Al iniciar una partida o crear una Sala de Amigos, se elige la modalidad de carrera. Cada modo tiene su propia pestaña independiente en el *Leaderboard*:

### 2.1. Modo Sprint / Reducida (Meta: Nivel $300$ — Duración: $8$ a $10\text{ min}$)
*(Nota matemática: En la progresión exponencial de $1.01^{n}$, los primeros $300$ niveles concentran la fase de construcción de la build y el primer gran pico de sinergias, lo que se traduce exactamente en **8 a 10 minutos** de juego real).*
* **Objetivo:** Destruir el Cubo del **Nivel $300$**.
* **Vida del Cubo Nivel $300$:** $20 \cdot 1.01^{299} \approx 391,7\text{ HP}$ ($\times 3 = 1.175\text{ HP}$ por ser Jefe Final de Sprint).
* **Vida Total Acumulada (Niveles $1$ al $300$):**
  $$HP_{\text{Sprint}} = \sum_{n=1}^{300} 20 \cdot 1.01^{n-1} = 20 \cdot \frac{1.01^{300} - 1}{0.01} \approx \mathbf{37.576\text{ HP}}$$
* **Ajuste de Ritmo para Sprint:** Para que el jugador experimente todo el arsenal en $8-10$ minutos, los umbrales de desbloqueo de armas se comprimen (Fusil en Nv. $35$, Escopeta en Nv. $80$, Katana en Nv. $140$, Cañón de Riel en Nv. $210$).

### 2.2. Modo Maratón / Completa (Meta: Nivel $1000$ — Duración: $20$ a $25\text{ min}$)
* **Objetivo:** Destruir el Monolito del **Nivel $1000$**.
* **Vida del Cubo Nivel $1000$:** $20 \cdot 1.01^{999} \approx 415.052\text{ HP}$ ($\times 3 = 1.245.156\text{ HP}$ como Jefe Final).
* **Vida Total Acumulada (Niveles $1$ al $1000$):**
  $$HP_{\text{Completa}} = \sum_{n=1}^{1000} 20 \cdot 1.01^{n-1} = 20 \cdot \frac{1.01^{1000} - 1}{0.01} \approx \mathbf{41.916.300\text{ HP}}$$
* **Progresión Estándar:** Desbloqueos de armas en niveles $50, 150, 300, 550$ y curva profunda pensada para optimizar múltiples ciclos de Prestigio y desbordamiento de críticos de Tier $3$ y Tier $4$.

---

## 3. Modelo Matemático y Sistemas de Desbordamiento

### 3.1. Suavizado de los Primeros Niveles (Early-Game Pacing)
Para evitar que los primeros $60$ segundos se sientan lentos antes de comprar las primeras mejoras:
* El clic/toque manual (o mantener pulsado el cubo en pantalla táctil) otorga una ráfaga de apoyo inicial de $+2.5\text{ golpes/s}$ adicionales al disparo automático del arma.
* **Vida en el Nivel $1$:** $20\text{ HP}$ ($Fórmula: HP(n) = 20 \cdot 1.01^{n-1}$).

### 3.2. Coste de las Mejoras y Compra en Bloque
Todas las mejoras comienzan costando **$10$ monedas** y suben un $+1\%$ por compra ($\times 1.01$). El coste de comprar $k$ niveles de golpe desde el nivel actual $x$ se calcula mediante la suma de la serie geométrica:
$$\text{Coste}(x, k) = \left(10 \cdot \frac{1.01^{x}}{1.01^{d}}\right) \cdot \frac{1.01^{k} - 1}{0.01}$$
*(Donde $d$ es el nivel de la mejora de Descuento de Tienda).*

### 3.3. Desbordamiento de Monedas (*Coin Drop Overflow*)
Las monedas caen **por cada impacto infligido**, empezando en un $50\%$ ($0.50$) y subiendo $+1\%$ aditivo por compra ($k$):
$$P_{\text{moneda}}(k) = 0.50 + (0.01 \cdot k)$$
Si $P_{\text{moneda}} > 1.00$ ($100\%$):
$$\text{Monedas Seguras por Golpe} = \lfloor P_{\text{moneda}} \rfloor, \quad \text{Prob. Moneda Extra} = P_{\text{moneda}} - \lfloor P_{\text{moneda}} \rfloor$$

### 3.4. Valor de cada Moneda
$$V_{\text{moneda}}(n, m) = 1.0 \cdot 1.01^{n-1} \cdot 1.01^{m} \cdot M_{\text{prestigio}}$$
*(Donde $n$ es el nivel del cubo y $m$ las compras de Pureza de Moneda).*

### 3.5. Desbordamiento de Críticos (*Tiered Crit Overflow*)
Sin límite superior. Cada compra ($c$) suma $+1\%$ aditivo a $P_{\text{crit}}(c) = 0.01 \cdot c$. El multiplicador base es $M_{\text{crit}}(d) = 2.0 \cdot 1.01^{d}$. Superar cada múltiplo del $100\%$ asciende el impacto al siguiente **Crit Tier**:

| Tier | Nombre del Impacto | Rango de $P_{\text{crit}}$ | Color del Texto Flotante | Multiplicador de Daño Aplicado |
| :--- | :--- | :--- | :--- | :--- |
| **Tier $0$** | Golpe Normal | $0\% - 99\%$ | **Blanco** (`#FFFFFF`) | $\text{Daño} \times 1.0$ |
| **Tier $1$** | Crítico | $1\% - 100\%$ | **Amarillo** (`#FFD700`) | $\text{Daño} \times M_{\text{crit}}$ |
| **Tier $2$** | Súper Crítico | $101\% - 200\%$ | **Rojo Intenso** (`#FF3333`) | $\text{Daño} \times (M_{\text{crit}} \cdot 2)$ |
| **Tier $3$** | Híper Crítico | $201\% - 300\%$ | **Morado Neón** (`#B026FF`) | $\text{Daño} \times (M_{\text{crit}} \cdot 4)$ |
| **Tier $k$** | Crítico Singularidad | $>300\%$ | **Cian Eléctrico** (`#00F0FF`) | $\text{Daño} \times (M_{\text{crit}} \cdot 2^{k-1})$ |

---

## 4. Sistema de Prestigio Equilibrado: "Overclock $1\%$"

*(Corrección respecto al prototipo v1 para evitar el exploit de spamear prestigios infinitos en los mismos niveles).*

* **Regla de Progresión Basada en Récord Neto + Rendimiento:**
  * El jugador gana **Cargas de Overclock** cada $10$ niveles superados ($10, 20, 30\dots$).
  * Para evitar que un jugador reinicie 30 veces en el nivel 50 y acumule un multiplicador infinito, cada Prestigio otorga:
    1. **Cargas de Récord ($100\%$ de eficacia):** $1$ punto de Overclock por cada $10$ niveles que **superen el nivel máximo histórico** de los prestigios anteriores.
    2. **Cargas de Repetición ($25\%$ de eficacia):** Por los niveles ya recorridos en prestigios previos, se obtiene $1$ punto de Overclock cada $40$ niveles (con un requisito mínimo de subir al menos $20$ niveles más que en el prestigio inmediato anterior para poder pulsar el botón).
* **Fórmula del Multiplicador:**
  $$M_{\text{prestigio}} = 1.01^{B_{\text{total}}}$$
  Con esta fórmula equilibrada, en una partida de $1000$ niveles haciendo $3-4$ prestigios estratégicos, $B_{\text{total}}$ oscilará entre $110$ y $160$ puntos ($\times 3.0\text{x}$ a $\times 4.9\text{x}$ permanente, o hasta $\times 15\text{x}$ si se invierte en el nodo pasivo de Potencia de Overclock), manteniendo el final emocionante sin romper el motor en $2$ segundos.

---

## 5. Arsenal y Poderes Pasivos (Cada $20$ Niveles)

### 5.1. Arsenal de Armas
1. **Pistola Táctica (Nv. $1$):** Daño $1.0\times$, Cadencia $1.0\text{ disp/s}$. Equilibrada.
2. **Fusil de Asalto (Nv. $50$ / Sprint Nv. $35$):** Daño $0.35\times$, Cadencia $4.0\text{ disp/s}$. Multiplica por $4$ la generación de monedas por impacto.
3. **Escopeta de Fragmentos (Nv. $150$ / Sprint Nv. $80$):** Dispara $6$ perdigones de $0.28\times$ daño; cada perdigón tira probabilidad independiente de moneda y crítico.
4. **Katana Monomolecular (Nv. $300$ / Sprint Nv. $140$):** Daño $2.2\times$, Crítico base $\times 3.0$ y añade un corte porcentual del $0.2\%$ de la vida máxima del cubo.
5. **Cañón de Riel "1%" (Nv. $550$ / Sprint Nv. $210$):** Daño $6.0\times$, $+25\%$ valor de moneda y transferencia del $100\%$ del daño *Overkill* a través de múltiples niveles consecutivos.

### 5.2. Catálogo de $8$ Poderes Pasivos (Draft de $3$ cartas cada $20$ niveles)
1. **Lluvia de Meteoritos:** Cae cada $8\text{ s}$ ($18\times$ daño en área + monedas).
2. **Tormenta de Rayos:** Cada $4\text{ s}$ caen $3$ rayos rápidos ($4.5\times$ daño c/u, cada uno suelta monedas).
3. **Fisura Sísmica:** Pulso cada $1\text{ s}$ ($1.8\times$ daño) que aplica **Fractura** ($+15\%$ de daño recibido por el cubo).
4. **Enjambre de Nanobots:** Pican cada $0.5\text{ s}$ con $+50\%$ de probabilidad adicional de soltar moneda.
5. **Singularidad Gravitatoria (Agujero Negro):** Almacena el $8\%$ de todo el daño infligido y detona cada $10\text{ s}$.
6. **Láser Orbital de Fusión:** Golpea $4$ veces/s e incrementa su daño un $+2\%$ compuesto por cada impacto consecutivo en el mismo cubo.
7. **Eco Temporal:** $10\%$ de probabilidad (+1% por mejora) de repetir gratis cualquier disparo $0.15\text{ s}$ después.
8. **Geoda de Criptomateria:** Cada $12\text{ s}$ brota un cristal en el cubo que estalla al recibir un golpe crítico, soltando $15$ monedas de golpe.

---

## 6. Salas de Amigos (Rooms) y Enlaces Compartibles

Para fomentar la viralidad orgánica en WhatsApp, Discord y Telegram sin obligar a los usuarios a registrarse con correo y contraseña:

1. **Creación Instantánea de Sala (`/api/rooms/create`):**
   * Un jugador pulsa **"Crear Sala con Amigos"**, introduce un nombre para el grupo (ej. *"Pique del Curro"*), elige el modo (**Sprint 300** o **Completa 1000**) y si desea **Semilla Fija (*Fixed Seed*)** o **Semilla Libre**.
   * El servidor genera un código único corto (ej. `CURRO-99` o `ONE-4829`) y devuelve una URL directa compartible: `https://onepercent.game/r/CURRO-99`.
2. **Semilla Compartida (*Fair Play Competitivo*):**
   * Cuando los amigos entran desde ese enlace, el PRNG (*Generador de Números Pseudoaleatorios*) del juego se inicializa con la `seed` de la sala.
   * De este modo, **a todos los amigos les salen exactamente las mismas $3$ cartas de Poderes Pasivos** en los niveles $20, 40, 60\dots$ Gana quien mejor gestione la tienda y los prestigios, eliminando el factor suerte.
3. **Leaderboard de Sala en Tiempo Real:**
   * Dentro de una sala, el encabezado muestra el récord actual del grupo (*"Récord a batir: Marcos - 08:42.15"*). Al terminar la partida, el tiempo se publica automáticamente tanto en la Sala Privada como en el Leaderboard Global.

---

## 7. Diseño UI/UX Mobile-First (Una Sola Mano) y Desktop

Habiendo comprobado el alto enganche del juego en pantallas móviles verticales, la interfaz se adapta dinámicamente sin requerir *scroll* de página completa:

* **Layout Móvil Vertical (`< 1024px` — `100dvh` sin scroll global):**
  * **Barra Superior ($8\%$ alto):** Nivel actual (`142 / 300`), Cronómetro Speedrun, Récord de la Sala y Monedas.
  * **Arena Interactiva ($37\%$ alto):** El Cubo en el centro, barra de vida, indicadores de poderes pasivos y botón flotante de **Overclock (Prestigio)** al alcance del pulgar.
  * **Panel Inferior con Pestañas Táctiles ($55\%$ alto):** Selector fijo `[x1] [x10] [x25] [MAX]` y $3$ pestañas grandes en la base de la pantalla:
    1. **Mejoras $1\%$** (Tarjetas compactas en cuadrícula de $2\times3$ para pulsar sin hacer scroll).
    2. **Arsenal** (Cambio rápido de arma).
    3. **Poderes** (Mejoras del $1\%$ de los poderes desbloqueados).
* **Layout Desktop (`>= 1024px`):**
  * Vista panorámica de $3$ columnas simultáneas (Telemetría + Arsenal a la izquierda, Arena 2D en el centro, Árbol de Mejoras a la derecha) con atajos de teclado.

---

## 8. Arquitectura Técnica con AstroJS + SQLite

### 8.1. Estructura del Proyecto en AstroJS (`output: 'server'` o `'hybrid'`)
Astro permite servir páginas HTML instantáneas para el SEO y las salas compartidas (con etiquetas OpenGraph dinámicas para que al pegar el enlace en WhatsApp aparezca *"¡Supera el récord de 08:42 en la sala Pique del Curro!"*), manteniendo el motor del juego aislado en el cliente.

```text
one-percent/
├── astro.config.mjs          # Configuración SSR (Node o Bun adapter)
├── data/
│   └── onepercent.db         # Archivo SQLite en modo WAL (persistente)
├── src/
│   ├── db/
│   │   ├── client.ts         # Conexión better-sqlite3 / bun:sqlite con WAL activo
│   │   └── schema.sql        # Tablas: rooms, runs, daily_seeds
│   ├── pages/
│   │   ├── index.astro       # Landing + Selector de Modo (Sprint 300 / Completa 1000) + Juego
│   │   ├── r/
│   │   │   └── [code].astro  # Página SSR de Sala de Amigos (carga datos y seed de la room)
│   │   ├── leaderboard.astro # Clasificaciones Globales (300 y 1000) y buscador de salas
│   │   └── api/
│   │       ├── rooms.ts      # POST: Crear sala | GET: Obtener ranking de sala
│   │       └── runs.ts       # POST: Validar firma anti-cheat y guardar tiempo en SQLite
│   ├── components/
│   │   ├── GameIsland.astro  # Isla contenedora del juego (Canvas 2D + UI reactiva ligera)
│   │   └── RoomHeader.astro  # Banner superior con enlace compartible al portapapeles
│   └── engine/
│       ├── GameLoop.ts       # Simulación determinista a 120 ticks/s + PRNG con Seed
│       ├── FormulaEngine.ts  # Cálculos puros del 1%, series geométricas y Críticos
│       ├── CanvasRenderer.ts # Renderizado 2D, partículas, rayos y textos flotantes
│       └── RunVerifier.ts    # Generador de log compacto y hash HMAC para el servidor
```

### 8.2. Esquema de Base de Datos en SQLite (Modo WAL)
Al inicializar la conexión en `src/db/client.ts`, se ejecuta `PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;` para soportar miles de lecturas simultáneas en microsegundos sin consumir apenas memoria RAM:

```sql
-- Tabla de Salas Privadas (Rooms)
CREATE TABLE IF NOT EXISTS rooms (
    code TEXT PRIMARY KEY,               -- Ej: 'CURRO-99'
    name TEXT NOT NULL,                  -- Nombre visible del grupo
    game_mode TEXT NOT NULL,             -- 'sprint_300' o 'full_1000'
    seed INTEGER NOT NULL,               -- Semilla numérica para el PRNG de cartas
    created_at INTEGER DEFAULT (unixepoch())
);

-- Tabla de Partidas (Leaderboard Global y por Sala)
CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_code TEXT NULL,                 -- NULL si es partida libre, o código de la room
    game_mode TEXT NOT NULL,             -- 'sprint_300' o 'full_1000'
    player_name TEXT NOT NULL,           -- Nickname del jugador (guardado en localStorage)
    time_ms INTEGER NOT NULL,            -- Tiempo oficial en milisegundos
    peak_dps REAL NOT NULL,
    prestiges INTEGER NOT NULL,
    weapon_used TEXT NOT NULL,
    passives_json TEXT NOT NULL,         -- Ej: '["meteor","lightning","laser"]'
    is_official INTEGER DEFAULT 1,       -- 1 = Legítima validada, 0 = Test/Asistida
    run_signature TEXT NOT NULL,         -- Hash de verificación de coherencia matemática
    created_at INTEGER DEFAULT (unixepoch()),
    FOREIGN KEY (room_code) REFERENCES rooms(code)
);

-- Índices compuestos para consultas en < 1ms
CREATE INDEX IF NOT EXISTS idx_leaderboard_global 
ON runs(game_mode, is_official, time_ms ASC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_room 
ON runs(room_code, game_mode, is_official, time_ms ASC);
```

---

## 9. Estrategia de Lanzamiento y Monetización Multiplataforma

1. **Fase 1: Web Viral (AstroJS en VPS ligero):**
   * **Cero anuncios intrusivos durante la partida** para no arruinar el cronómetro de *speedrun*.
   * Crecimiento viral mediante los enlaces de **Salas de Amigos (`/r/CODIGO`)** y los dos modos de tiempo ($8\text{ min}$ para partidas rápidas desde el móvil y $22\text{ min}$ para partidas profundas).
   * Enlace de *Wishlist* para Steam, botón de soporte voluntario y desbloqueo opcional de paquetes de *Skins Cosméticas del Cubo y Sonidos ASMR*.
2. **Fase 2: Android e iOS (Empaquetado directo desde el proyecto Astro/TS con Capacitor):**
   * Modelo **"Free-to-Try" honesto**: El **Modo Sprint (Nivel $300$)** es $100\%$ gratuito y sin anuncios. Desbloquear el **Modo Maratón (Nivel $1000$)**, la creación ilimitada de Salas Privadas y las *Skins* del cubo tiene un pago único (*Unlock Full Game*) de **$1,99\text{ €} - 2,99\text{ €}$**.
3. **Fase 3: Steam (PC Desktop vía Tauri / Electron):**
   * Lanzamiento directo a precio reducido (**$2,99\text{ €} - 3,99\text{ €}$**), sin microtransacciones, integrando Logros de Steam, *Steam Leaderboards* sincronizados con el backend Astro y modos de desafío adicionales (ej. *Modo Hardcore $1.02\%$*).