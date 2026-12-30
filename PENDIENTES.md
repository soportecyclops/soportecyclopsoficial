# PENDIENTES — bitácora de trabajo y lo que falta

Leer esto al empezar una sesión. Actualizarlo al terminarla: lo hecho pasa a
"Hecho" con su commit, lo que surge va a "Pendiente". No se publica (`*.md`
está en `.vercelignore`).

Sin ramas abiertas: sólo `main`. `mejoras-diseno` (abf51ed), `blog-buscador`
(dcd993e) y `seo-limpieza` (3e4f9c3) se mergearon y se borraron, en local y
en GitHub.

---

## Pendiente

### Servicios y precios unificados (30/12, rama `claude/project-thread-581b0q`)
Hecho en la rama, con las opciones recomendadas a Juan. **Falta que Juan confirme cada dato antes de mergear.**
- [x] Factura C en `faq.html`, `politica-de-privacidad.html` y `chatbot.js` (`servicios-pymes.html` ya lo decía).
- [x] Consulta inicial sin cargo; diagnóstico en taller $10.000, se descuenta si se acepta el trabajo: `index.html`, `faq.html`, `servicios.html`, `soporte.html`, `chatbot.js`.
- [x] CCTV: control técnico a distancia (que cámaras y grabador funcionen), sin mirar imágenes ni responder a robos.
- [x] Automatización de procesos, aparte de la domótica: pestaña y tarjeta en `servicios.html` (`#procesos`), pestaña en `servicios-pymes.html`, opción `info_procesos` en `chatbot.js`.
- [ ] Confirmar factura, CCTV y automatizaciones.
- [x] Alarmas: se sacó "monitoreo 24/7 con respuesta" de `servicios.html` y `chatbot.js`. Juan contestó "supongo que no" a si trabaja con una central; reponerlo si lo corrige.
- [x] `chatbot.js` y `herramientas/reparar-o-comprar.html` calculaban remoto y visita en dólares (USD 10 y 20); ahora muestran $20.000 y $30.000 por hora, como `servicios.html`.
- [x] Confirmado por Juan (30/12): si el equipo no tiene arreglo, el diagnóstico no se cobra; la visita técnica a domicilio sí. Aplicado también en `nosotros.html`.
- [x] Servidor de Iris: 192.168.0.200 pasó a 192.168.88.252, actualizado en `admin.html` y `CLAUDE.md`.
- [ ] N.O.M.A.D. sigue como 192.168.0.201 en `admin.html`: falta la IP nueva. Si los accesos ya se guardaron desde el panel, cambiar también ahí la de Iris.
- [ ] Iris: llevar los mismos datos a `05-catalogo.md` en el servidor (no está en el repo).

### Seguridad de Code.gs / admin.html (27/11, rama `iris-primero`)
- [x] Código: `Code.gs` verifica el ID token de Google (tokeninfo: aud, iss, exp, email verificado, email en ADMIN_EMAILS) en todas las acciones admin de lectura y escritura; `admin.html` manda `credential` en `apiGet`/`apiPost` y vuelve al login si la sesión vence.
- [x] (URL nueva aplicada 27/11) **Pegar `Code.gs` en Apps Script y crear una implementación nueva** (la URL vieja pudo leerse sin login); cambiar `CONFIG.APPS_SCRIPT_URL` en `admin.html`, `appsScriptUrl` en `chatbot.js` y `APPS_SCRIPT_URL` en `cliente.html`. Tiene que existir `portalGet_`/`portalPost_` en otro archivo del proyecto.
- [x] `cliente.html:287`: typo `hhttps://` corregido con la URL nueva. `diags_por_email` y `verificar_acceso` siguen públicos. Sin tocar: `admin.html` h1, meta description, img width/height.

### Contacto: Iris primero (27/11, rama `iris-primero`)
- [x] WhatsApp de Iris (+54 9 11 5175-8025) antes que el teléfono (+54 9 11 6680-4450) en 15 pies/bloques, 3 herramientas, `soporte.html` e `index.html`; `contactPoint` en el JSON-LD de `index.html`; `admin.html:392` corregido.
- [ ] Sin tocar, a decidir: `chatbot.js:28/1995`, `cliente.html:705`, `Code.gs:620/685/724` y `admin.html:539/1582` siguen con +54 9 11 6680-4450 (config/PDF/mails).
- [ ] Revisión de `admin.html` (carga, consola, enlaces, seguridad, /chequeo-pagina): pendiente de informe.

### Buscador y «Más leídos» del blog (25/11, rama `blog-buscador`)
- [ ] **Apps Script del portal** (el de `AKfycbwYHX…`, el mismo de `preguntas_publicas`):
  pegar este código y, al principio de `doGet`, la línea
  `var _v = vistasGet_(e); if (_v) return _v;`. Después: Implementar → Administrar
  implementaciones → editar → Nueva versión (misma URL). Hasta entonces el
  índice muestra la lista fija «Para empezar».
  ```js
  function vistasGet_(e) {
    var a = e && e.parameter && e.parameter.action;
    if (a !== 'blog_vista' && a !== 'blog_mas_leidos') return null;
    var props = PropertiesService.getScriptProperties();
    if (a === 'blog_vista') {
      var slug = String(e.parameter.slug || '').toLowerCase();
      if (!/^[a-z0-9-]{3,90}$/.test(slug)) return jsonResponse({ ok: false });
      var lock = LockService.getScriptLock();
      lock.tryLock(3000);
      var v = JSON.parse(props.getProperty('blog_vistas') || '{}');
      v[slug] = (v[slug] || 0) + 1;
      props.setProperty('blog_vistas', JSON.stringify(v));
      lock.releaseLock();
      return jsonResponse({ ok: true });
    }
    var cache = CacheService.getScriptCache(), c = cache.get('blog_top');
    if (c) return jsonResponse(JSON.parse(c));
    var w = JSON.parse(props.getProperty('blog_vistas') || '{}');
    var top = Object.keys(w).map(function (k) { return { slug: k, vistas: w[k] }; })
      .sort(function (x, y) { return y.vistas - x.vistas; }).slice(0, 10);
    var r = { ok: true, top: top };
    cache.put('blog_top', JSON.stringify(r), 1800);
    return jsonResponse(r);
  }
  ```
- [ ] **Plantilla del CMS**: si al publicar un artículo el Apps Script del blog
  regenera `blog/index.html`, va a pisar el buscador. Llevar a la plantilla:
  el `<form id="blogBuscar">`, el bloque de filtros/estado/vacío, la tarjeta
  `#masLeidos`, los `<h3>` de las tarjetas y `<script src="/js/blog-buscador.js" defer>`.
- [ ] Artículos (cambio masivo, mostrar plan): «Seguí leyendo» es igual en
  los 83 (mismos 3 de Seguridad) → relacionados por categoría; «6 min de
  lectura de lectura» duplicado; fecha del artículo (2025) distinta de la
  del JSON (2026); buscador chico en la barra lateral; «¿Te sirvió?».
- [ ] Duplicados: `windows-10-sin-soporte` y
  `tu-pc-con-windows-10-ya-no-recibe-actualizaciones-que-hacer-ahora` (mismo
  tema, los dos en el sitemap); `articulo-prueba.html` publicado.
- [ ] Orden de hojas de `blog/index.html`: `main.css` y `blog-index.css` antes
  de `nav.css` (regla 3).

### Acordado para la próxima sesión (puntos 3, 4 y 5 de la auditoría del 25/11)
- [ ] **3. Colores fijos en JS → clases en `css/`.** `main.js` arma el aviso
  de cookies con `style.cssText` y el botón «Aceptar» en `#2563eb` (azul
  viejo); los mensajes del formulario usan `#fee2e2`, `#991b1b`, etc.
  `agenda.js` también pone estilos. `Code.gs` tiene 36 colores (5 `#2563eb`)
  en los mails: se edita aparte en el editor de Google.
- [ ] **4. Unificar paletas privadas con `tokens.css`.** `admin.css`,
  `admin-blog.css`, `admin-portal.css`, `cliente.css`, `cliente_panel.css` y
  `herramientas/base.css` tienen su propio `:root`:
  - `--amber` vale `#d97706` (admin-blog, admin-portal, cliente_panel, base)
    o `#f59e0b` (admin, cliente) contra `#b45309` en tokens.
  - `cliente.css`: `--transition: all .25s` (§7/§10), `--radius: 14px`.
  - `admin.css`: `--accent` azul (en tokens es cyan), sombras y verde
    propios, tipografías DM Sans y JetBrains Mono.
  - Alias cortos (`--dark`, `--g50`…`--g900`, `--green`, `--red`) que
    duplican tokens con hex.
- [ ] **5. Separar `css/base.css` de `tokens.css`** (héroes de segmento, foco,
  estados, área táctil, movimiento reducido, base de títulos) y **mover §13–§15
  de DESIGN.md** (skills, MCP, Motion, demos) a CLAUDE.md o `docs/`.
  Es mover archivos y contenido: mostrar el plan antes.

### Buscador y SEO (después del merge)
- [x] **Vista previa de `seo-limpieza` verificada** con `vercel curl` (25/11):
  `/`, `/blog/`, `/blog`, `/herramientas/`, `/demos/`, una demo y artículos
  (`.html` y carpeta) → 200; `/no-existe`, `/blog/no-existe`, `/servicios`,
  `/x/y/z` → 404 con 404.html y sus 5 recursos en 200; las 6 redirecciones
  → 301 al destino correcto; sitemap publicado con 98 URLs, 0 lastmod, sin
  demos ni duplicado; demo con `noindex` y sin JSON-LD.
  `/servicios` y las otras 12 públicas de la raíz sin `.html` ahora dan 301
  a su `.html` (8cd75c8).
- [x] Mergeadas a `main`: `blog-buscador` (dcd993e) y después `seo-limpieza`
  (3e4f9c3). Verificado en producción (ver "Hecho").
- [x] **Relevancia del buscador** (665e7c2): título primero, sinónimos a
  mitad de peso, corte al 50 %. «wifi» ya no trae el del disco duro.
- [ ] Relevancia, lo que queda: «me hackearon el mail» pone primero «Estafas
  por WhatsApp y mail» y segundo «Me hackearon el correo» (empatan en
  título: palabra literal + sinónimo cada uno). «no me anda la impresora»
  pone «Cómo elegir impresora» antes que «La impresora no imprime»: el
  buscador no entiende que «no me anda» pide un problema. Posible mejora:
  premiar frases o palabras de falla («no anda», «no imprime», «se corta»).
  «la compu anda lenta» todavía incluye «Monitor y puesto de trabajo» (6.º).
- [ ] Buscador, deuda menor del auditor: chips «Frecuentes» con radio pill;
  `<h4>` nuevo en la barra lateral del blog (mismo patrón heredado).
- [x] HTML del duplicado de Windows 10 y su fuente en `blog-test/` borrados
  (1fee14e); las 301 quedan.
- [x] `404.html`: orden de hojas tokens → FA → nav → main → 404 (1fee14e).
- [x] `404.html` con `<meta name="description">` (2e1ed70); el `noindex,
  follow` ya estaba.

### Encontrado y sin agendar
- [ ] **Orden de hojas en `blog/index.html`**: `main.css` y `blog-index.css`
  antes que `nav.css` (regla 3). Hero del blog con degradé 135deg y literales.
- [ ] `demos/index.html`: error de consola "Elementos del chatbot no
  encontrados" (ya estaba).
- [ ] **Iconos oscuros en las tarjetas de `herramientas/index.html`**: mismo
  problema que tenían las del blog (heredan color oscuro sobre fondo oscuro).
  Ver `docs/capturas/blue-autoref/herramientas-despues-1280.png`.
- [ ] **Space Grotesk 800 no existe** (la familia llega a 700). El CSS pide 800
  87 veces y se ve como 700. Decidir: bajar esas reglas a 700, o cambiar de
  fuente. Además, ninguna regla pide hoy Space Grotesk 600 (el H3 de §3).
- [ ] **Degradés de las tarjetas de artículos** (`main.css` ~1838–1843): cinco
  `linear-gradient(135deg…)` → color sólido, como `.redes`. Mismo patrón en
  las tarjetas de `herramientas/`.
- [ ] Deuda en las reglas tocadas esta sesión (ver auditorías): `.wa-btn`
  (pill, sombra en reposo, `-2px` en hover), `.social-links a`, `.blog-card`
  (hover `-6px`, borde azul viejo), `margin-bottom: 9px` en `.blog-card-body h3`.
- [ ] **152 usos del azul viejo** `#2563eb` / `rgba(37,99,235,…)`: main.css 35,
  cliente.css 11, admin.css 9, presencia-web 7, soporte.css 6, Code.gs 5…
- [ ] **`/chequeo-pagina` en herramientas/**: dos `<h1>` en 3 calculadoras, salto
  h1→h3 en el índice, logo sin `width`/`height`. En `cliente.html`: error
  "Elementos del chatbot no encontrados" en consola.
- [ ] Avisos de área táctil que quedan: los dos enlaces dentro del texto del
  hero de index (probablemente aceptables) y la nav de `herramientas/`
  (34 px de alto).
- [ ] `soporte.css` copia ~20 reglas de la barra que ya están en `nav.css`
  (pierden siempre por especificidad): peso muerto.
- [ ] **CLAUDE.md desactualizado**: dice 337 artículos (hay 85) y 364 bloques
  `<style>` (queda 1, la vista previa de `admin-blog.html`).
- [ ] 757 atributos `style=""` en 194 HTML (admin.html 118, presencia-web 63,
  index 51).

---

## Hecho

### 25/11/2026 — buscador del blog (rama `blog-buscador`)
| Commit | Qué |
|---|---|
| b422133 | `blog/index.html`: buscador por problema (texto completo de `data/blog-articles.json`, sinónimos, sin tildes, `?q=` y `?cat=` en la URL, tecla `/`), filtros por tema, estado con `aria-live`, vacío con Iris y WhatsApp con la búsqueda escrita, «Más leídos» con lista fija de respaldo; tarjetas `h4`→`h3` bajo un `h2`. `js/nav.js`: cuenta una vista por sesión en cada artículo |

### 25/11/2026
| Commit | Qué |
|---|---|
| 2590934, c7b01a1, 0b5529c | Guardián de reglas duras, skill `/chequeo-pagina`, agente `auditor-tokens` |
| 4ca7d78 | Jerarquía de títulos en index y soporte; fuera `outline:none` del input |
| b025509 | `main.css`: 4 comillas escapadas `\'` → `'` (títulos del blog en Space Grotesk) |
| c19b297 | `soporte.css`: fuera la sección muerta del input del chat |
| fd5f07f | Token `--tap: 44px` y área táctil de 44 en menú, redes, checkbox, breadcrumb, WhatsApp |
| 4ba4955 | `soporte.html`: `nav.css` antes que `soporte.css` (0 píxeles de diferencia) |
| 02d3406 | Fuera la trama de puntos de las tarjetas de artículos |
| 08b90b3 | Iconos de las tarjetas de artículos en `--white` |
| 8609061 | Contraste de `--blue-dark` (11.64:1); capturas en `docs/capturas/` (fuera del deploy) |
| 12f3b10 | Fuera `--blue: var(--blue)` en 5 hojas: `--blue` estaba vacía en herramientas/ y cliente.html (botón «Contacto» invisible, enlaces negros) |
| 0e2aed3 | Google Fonts: Space Grotesk 600 agregado en 195 HTML y la plantilla `.njk` |
| b547901 | DESIGN.md: estados al 25/11 y contrastes de `--blue-light`, `--navy`, `--blue-ui`; este archivo |
| d0c4e7b | `.gitattributes` con `* text=auto eol=lf` y `git add --renormalize .`: 89 archivos que el repo guardaba con CRLF o mezclado (`blog-test/`, `data/*.json`, `forms/google-sheets.js`) pasan a LF. Sin cambios de contenido. |

| abf51ed | Merge de `mejoras-diseno` a `main` (en producción) |

### 25/11/2026 (tarde) — `blog-buscador` y `seo-limpieza`, mergeadas a `main`
| Rama | Commit | Qué |
|---|---|---|
| blog-buscador | b422133 | Buscador por problema, filtros por tema y «Más leídos» (parche) |
| blog-buscador | 2303ec3 | Correcciones del auditor: foco cian en el hero, campo sin sombra y radio chico, transiciones con `--dur`/`--ease` |
| blog-buscador | 2c77fe7 | `nav.js`: fuera la excepción de `articulo-prueba` |
| seo-limpieza | 9985a00 | `vercel.json` sin la reescritura comodín: rutas inexistentes → 404 con `404.html` (antes portada con 200). `404.html` con rutas absolutas |
| seo-limpieza | 25dbc72 | Demos: `noindex, follow` en las 11, fuera el JSON-LD ficticio de 5, fuera del sitemap |
| seo-limpieza | ad3da26 | Duplicado de Windows 10: 301 ×3 a `windows-10-sin-soporte.html`, fuera del sitemap y del JSON |
| seo-limpieza | 9a6fdb0 | `articulo-prueba` borrado (HTML ×2 y `.md`), 301 ×3 a `/blog/` |
| seo-limpieza | 6693080 | `sitemap.xml` sin `<lastmod>` (98 URLs) |
| seo-limpieza | 1fee14e | Borrados los HTML del duplicado y su `.md`; orden de hojas en `404.html` (0 píxeles de diferencia) |
| main | dcd993e | Merge `blog-buscador` |
| main | 3e4f9c3 | Merge `seo-limpieza` |
| main | 8cd75c8 | `vercel.json`: 301 de las 13 públicas de la raíz sin `.html` (con y sin barra) a su `.html`. Verificado en producción: 26 × 301 → 200 |
| main | 2e1ed70 | `404.html`: meta description |
| main | 665e7c2 | Buscador: título primero, sinónimos a mitad de peso, corte al 50 %. En producción: «compu anda lenta» 21 → 6, «wifi» 6 → 4 |
| — | — | Ramas `blog-buscador`, `seo-limpieza` y `mejoras-diseno` borradas (local y GitHub) |

Nota: la copia de trabajo puede seguir teniendo archivos en CRLF hasta que
se vuelvan a escribir o se haga checkout; Git ya no los marca como
cambiados y siempre los guarda en LF.

Herramientas de verificación usadas (scratchpad, no versionadas): capturas
y diferencia de píxeles con la librería Playwright del repo; el MCP de
Playwright no conectó en esta sesión.

## Auditoría SEO / accesibilidad — 2026-12-03

Informe completo: `AUDITORIA-SEO-2026-12-03.md` (en `C:\Webs`).

### Hecho en el repo
- Enlace «Saltar al contenido» + `<main id="main">` en las páginas públicas; `lang es-AR`.
- Logo: nombre accesible = texto visible; `aria-label` en los `<nav>` cuando hay más de uno.
- Contraste: pie, `.mod-nota`, `.verified`, etiquetas de sección, botones de compartir.
- JSON-LD del negocio unificado (`@id` `#negocio`), `Service` en servicios-hogares, metas/OG/Twitter completas.
- Íconos: `favicon.ico` (48), `icon-192`, `apple-touch-icon`, `logo-512` (escalados desde 54×56: conviene un logo mayor/vectorial).
- `sitemap.xml`: sin `soporte.html` (noindex), con `lastmod` desde git. Canónica de `/blog/` corregida.
- `vercel.json`: cabeceras de seguridad, `X-Robots-Tag` en páginas privadas, caché de `/public/`.

### Pendiente (depende del dueño / fuera del repo)
- Presentar el sitemap en Search Console y Bing Webmaster.
- Redirección apex → www: pasar de 307 a 301/308 (Vercel/Cloudflare).
- `consorcio.` y `tienda.`: `X-Robots-Tag: noindex` en Cloudflare; no exponer el servidor de desarrollo de consorcio.
- Analítica (GA4 / Clarity / Cloudflare Web Analytics): hace falta el ID.
- Perfil de Google Business: categorías, área de servicio, horarios, enlace con UTM, reseñas, publicaciones.
- Landings por zona (mayor palanca de alcance): requieren zonas y casos reales.

### Pendiente en el código
- Orden de encabezados (h4 tras h2) en servicios*, presencia-web, nosotros, faq, opiniones.
- Landmarks `region` en héroes de blog, banner de cookies y botón de WhatsApp.
- Contraste: botón `#wa` de almacenamiento-camaras, `.sel .d`, login.
- Rendimiento: precarga de la imagen LCP de nosotros, Font Awesome/Google Fonts autoalojados.

## SEO de contenido — 2026-12-16 (commit c781999, merge 6b64f24 en main)

Informe y guía: `GUIA-SEO-LOCAL-2026-12-16.md` (en `C:\Webs`).

### Hecho en el repo
- Blog, 82 artículos × 2 copias (`blog/<slug>.html` y `blog/<slug>/index.html`):
  - Párrafo `.art-servicio` antes del `.cta-box` con enlace a la página de servicio que corresponde (antes sólo 1 de 83 enlazaba a servicios).
  - Meta description, `og:description` y `twitter:description` nuevas, 130–158 caracteres.
  - `<title>` de 60 caracteres o menos (44 pasaban), igual en las dos copias; el sufijo `| Soporte Cyclops` sólo si entra.
  - `BlogPosting` con `datePublished`/`dateModified` (fecha visible del artículo), `image`, autor `Person` (Juan Pablo Alza → `nosotros.html`), `publisher` con `@id #negocio`, `inLanguage`, `articleSection`.
  - Corregido "de lectura de lectura" y el `<p><div class="cta-box">` inválido; `&amp;quot;` doble en 2 artículos.
- `blog/index.html`: título y descripción nuevos.
- `index.html`: description de 155, sin `meta keywords`, título y OG sin em-dash.
- `servicios.html`: JSON-LD `Service` con `OfferCatalog` de 7 servicios; títulos sin em-dash en servicios, faq, opiniones y proyectos.
- `sitemap.xml`: + proyectos, pronto, consorcio, politica-de-privacidad (101 URLs).
- `rel="nofollow"` en los enlaces a `consorcio.`/`tienda.` de 404, login y el botón de pronto.
- `PRODUCT.md`: lista de señales de texto generado por IA a evitar.

### Seguridad del Apps Script — 2026-12-16 (sin commit)
- `Code.gs` v4.6: `verificar_acceso` toma el email del ID token de Google (antes, del parámetro: cualquiera consultaba o daba de alta emails ajenos). `registro_cliente` sólo crea clientes nuevos. Alta de diagnóstico con tope de 60/hora y 3 correos/día por destinatario. Errores internos ya no van al navegador. Chequeo de que `portalGet_`/`portalPost_` existan.
- Borradas las acciones `diags_por_email`, `buscar_diag`, `update_perfil` (leían y cambiaban datos de clientes sin credencial), `get_all_diags`, `ultimo_num` y las funciones `test*` (dos escribían datos reales).
- Borrados `cliente.html` + `css/cliente.css`: portal viejo sin enlaces y roto (dos `mostrarPortal` en el mismo `<script>` se llamaban a sí mismas). Redirección 301 `/cliente(.html)` → `/login.html` en `vercel.json`.
- Borrado `documentos-apps-script.gs`: instrucciones de instalación viejas, ya integradas en `Code.gs`.
- `login.html` manda el ID token a `verificar_acceso`.
- Prueba: `node tests/code-gs.prueba.js Code.gs` (20 reglas; con el código anterior fallan 9).

### Limpieza — 2026-12-16 (sin commit)
Todo sigue en el historial de git si hace falta recuperarlo.
- Borrados, sin referencias en ningún archivo: `css/proyectos.css` (la reemplazó `proyectos-pagina.css`), `data/news.json`, `data/services.json`.
- Borrado `blog-test/`: plantilla eleventy vieja, no se publicaba (87 archivos versionados más 22 MB de `node_modules` y 3,5 MB de `_site` generados).
- Borrado `docs/capturas/` (8,9 MB de capturas antes/después). Las menciones a esas capturas en las sesiones anteriores de este archivo quedan como registro histórico.
- `.gitignore` y `.vercelignore` sin las reglas de `blog-test/`; `docs/` sigue ignorado por Vercel por las dudas.
- Se quedan: `googlebd53b05077bd0f90.html` (verificación de Search Console) y las fotos sin usar de `public/images/` (`foto-about`, `foto-hero-bg`, `foto-tecnico-camara`, `foto-tecnico-cctv`, `foto-tecnico-desk`, `icon-48`, `logo-nav`): son fotos reales de trabajo, para usarlas en la web (DESIGN.md §10).

### Hecho fuera del repo (16/12, puntos 8 y 10)
- Search Console (propiedad prefijo `https://www.soportecyclops.com.ar/`): sitemap enviado por primera vez; indexación pedida para home, servicios, las 4 de segmento, `/blog/` y `faq.html`. Informe: 107 indexadas, 10 no (2 404 inofensivos: `/blog/politica-de-privacidad…` viejo y `/100` del texto "puntaje/100").
- Bing Webmaster: sitio importado desde Search Console, sitemap en proceso.
- Cloudflare: "Share site and page insights" (ex Crawler Hints / IndexNow) ya estaba activo.
- Vercel (proyecto `soportecyclopsoficial`): redirección `soportecyclops.com.ar` → `www` pasada de 307 a 308.
- Cloudflare, AI Crawler and Agent access policies: Search, Training y Agents en Allow. El robots.txt publicado ya no bloquea GPTBot, ClaudeBot, Google-Extended, etc.
- `consorcio.…/@vite/client` ya no expone el servidor de desarrollo.

- Cloudflare: Email Address Obfuscation apagada (generaba el enlace roto `/cdn-cgi/l/email-protection` en todas las páginas y el script `email-decode.min.js`). Minimum TLS Version subida de 1.0 a 1.2.
- Informe Wakaris revisado con causa y arreglo de los 13 hallazgos: `C:\Webs\INFORME-WAKARIS-2026-12-16.md`.

### Panel de admin — 2026-12-16 (sin commit)
- **Roto en producción**: todas las acciones admin devuelven `error_verificacion` y el panel muestra todo en cero. Causa: Google rechaza `UrlFetchApp.fetch` ("No cuentas con el permiso … script.external_request"); el `catch` de `verificarToken_` lo convertía en `error_verificacion`. Pasa con las versiones publicadas (v4.3 y v4.2), no con la v4.6, que no está publicada.
- `Code.gs`: nueva `autorizarPermisos()` para disparar la pantalla de permisos desde el editor.
- XSS almacenado corregido: la severidad del chatbot público se mostraba sin escapar en el panel (`badgeSev`/`badgeEstado`) y podía robar el ID token de admin. `admin.html` escapa y limpia clases (`claseSegura`); `Code.gs` limpia lo público con `limpiarDiagPublico_` y `textoSeguro_` (fórmulas de Sheets, largo, severidad válida, estado y número los pone el servidor). Prueba: 27/27.
- `admin.html` avisa una vez si el servidor no puede verificar, en vez de mostrar ceros.

- **Resuelto el mismo día**: permisos aceptados por el dueño (`autorizarPermisos` respondió 400, lo esperado). `Code.gs` v4.6 pegado en el proyecto "Soporte Cyclops Diags" (idéntico al repo, comprobado por hash; `Portal.gs` sin tocar) y publicado como **versión 18** en las dos implementaciones: "v4.6 seguridad 16122026" (`AKfycbzl…`, admin y chatbot) y "Versión 10" (`AKfycbwY…`, login, portal y blog). Las dos responden `Cyclops API v4.6`; el panel volvió a traer datos (21 diagnósticos, 2 citas, 7 clientes) y el portal responde. `login.html` ya no manda el `&email=` de transición.
- Tickets y Agenda del panel quedaban en "Cargando…" cuando el dashboard ya había traído los datos (no se veía con el panel vacío). Corregido en `showSection` (commits 7fed66d y a433bfa).
- **Accesos rápidos editables** (`Code.gs` v4.7): botón "Editar accesos" en el panel; las tarjetas se guardan en la hoja "Accesos" de la planilla (`admin_accesos` / `admin_guardar_accesos`, sólo admin, sólo URLs http/https, icono y color de lista cerrada). Mientras no se guarde nada se muestran las de siempre más **Zoho Mail** (`https://mail.zoho.com/zm/`). Publicado: versión 19 en "Versión 10" (portal) y versión 20 en "v4.7 accesos rapidos 16122026" (admin), mismo código. Prueba: 32/32.
- Quedan otras 4 implementaciones activas en el proyecto con versiones viejas ("Sin título" v16, "Code v4.2" v14 `AKfycbxLAM…`, "Admin apps script" v9, "v2.4 - Fix PDF" v8). Ningún archivo del repo las usa; siguen exponiendo código anterior. Archivarlas si nada externo las llama.

### Pendiente (dueño)
- ~~**Publicar `Code.gs` v4.6**~~ (hecho el 16/12, ver arriba) (seguridad, hecho en el repo el 16/12, sin publicar). Pasos: abrir el proyecto en script.google.com, comprobar que tenga el archivo con `portalGet_`/`portalPost_` (no está en el repo), pegar `Code.gs`, y en Implementar > Gestionar implementaciones editar **las dos** implementaciones con "Nueva versión" (no crear una nueva: cambiaría la URL). Comprobar abriendo cada URL `/exec` sin parámetros: tiene que decir `Cyclops API v4.6`. Al 16/12 respondían v4.3 (`AKfycbzl…`, admin y chatbot) y **v4.2** (`AKfycbwY…`, login, portal y blog).
- ~~Quitar el `&email=` de transición en `login.html`~~ (hecho el 16/12).
- Política de privacidad: titular, CUIT y domicilio (Ley 25.326, art. 6).
- Aviso de cookies: el texto dice que se analiza tráfico con cookies y no es así; corregir o quitar.
- Imagen del héroe (`foto-tecnico-rack.jpg`, 208 KB) en AVIF/WebP con `srcset`: LCP móvil 3,3 s.
- CSP en `vercel.json` (primero Report-Only), DMARC a `quarantine`, `<header>`, `llms.txt`.
- Punto 7: perfil de empresa de Google.
- Activar 2FA en Vercel (lo pide el panel).
- Revisar Search Console en una semana: estado del sitemap y de las 8 URLs pedidas.
- Datos por zona (casos, tiempos, fotos) para las 3 primeras páginas de zona.
- `og:image` propia por artículo (hoy los 83 comparten `og-preview.jpg`).
- `data/blog-articles.json` (`resumen`) no se tocó: el buscador sigue mostrando el resumen viejo.
