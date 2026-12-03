# Regalazo

MVP público y mobile-first de recomendaciones de regalos. La experiencia funciona casi sin escribir: se responde con toques y devuelve 10 ideas contextualizadas con búsquedas de salida hacia la tienda de Amazon elegida.

## Estado actual

- Asistente de 8 pasos: relación, género, edad aproximada, ocasión, presupuesto, gusto principal, estilo y país del comprador.
- Motor determinista local con catálogo editorial y ranking por coincidencias.
- Catálogo editorial de 390 ideas y 19 enfoques. Navidad, Reyes y Amigo invisible amplían las búsquedas de temporada, con topes de 10, 15 y 20 € y filtros de edad.
- Las tandas combinan seis recomendaciones editoriales y cuatro de descubrimiento. El descubrimiento usa tipos de regalo de una clasificación independiente y búsquedas por perfil capaces de encontrar otros tipos en Amazon.
- Un único modo de resultado: Mejor encaje. “Ver otras ideas” genera otra tanda relevante y el historial anónimo local evita repetir composiciones para el mismo perfil.
- Diez recomendaciones con título, motivo y enlace de salida. Las ideas editoriales muestran un precio orientativo y las de descubrimiento muestran el tope de búsqueda. Cuando Amazon devuelve un producto válido, la tarjeta muestra su foto, título, precio y ficha, y mantiene “Ver similares”. Si la API no está disponible, todas las tarjetas conservan la búsqueda correspondiente.
- Cada idea permite copiar o compartir su enlace por WhatsApp, X o Telegram. Si Amazon devuelve una ficha, se comparte el enlace al producto. En caso contrario, se comparte la búsqueda afiliada. Los enlaces a selecciones creados en versiones anteriores siguen abriendo sus resultados.
- Responsive endurecido para móvil estrecho: panel de compartir contenido dentro de la tarjeta, controles que pueden envolver texto largo y cero overflow horizontal.
- PWA instalable: manifest, icono, service worker de shell y aviso de instalación solo cuando el navegador lo permite. Esto deja el producto listo para empaquetarlo más adelante como Android/TWA sin mantener una app nativa desde el día uno.
- El aviso PWA es compacto, aparece con retraso para no tapar el selector y se controla desde `APP_CONFIG.installPromptEnabled` y `APP_CONFIG.installPromptDelayMs` en `app.js`; basta con cambiar el primer valor a `false` cuando haya que ocultarlo.
- El idioma inicial respeta una preferencia guardada por el usuario; si no existe, usa el idioma del navegador o del sistema cuando está disponible y cae a inglés. Elegir otro idioma lo deja como preferencia persistente.
- Modo oscuro alternable con un solo icono en todas las páginas; respeta la preferencia del sistema en la primera visita, recuerda la elección localmente y evita el destello claro gracias a un preloader inline.
- En resultados, “Ver otras ideas” ofrece una nueva tanda relevante con una transición suave. Respeta `prefers-reduced-motion`.
- Al elegir Navidad o entrar por su atajo, cae nieve unos segundos. La animación queda oculta con la opción de reducir movimiento.
- Bloque de descubrimiento semanal que rota automáticamente una idea distinta cada siete días, sin añadir un feed, una base de datos ni un deploy manual. Si está disponible la API autorizada, consulta un producto real para mostrar título, imagen, precio y ficha; conserva “Ver similares” como búsqueda alternativa y degrada a la búsqueda editorial si no hay ficha válida.
- Dominios de Amazon localizados para España, Estados Unidos, Reino Unido, Alemania, Francia, Italia y Canadá.
- La etiqueta de afiliación actualmente configurada y pendiente de validación operativa es `lamamihacker-21` para España. Los demás marketplaces abren enlaces sin etiqueta hasta configurar y verificar un tracking ID propio; nunca se reutiliza una etiqueta de otro país.
- Sin registro ni nombres. El ranking principal corre en el navegador; cuando está activa la capa de producto, solo se envían a una función temporal los términos de búsqueda generados, el país y el límite de presupuesto, sin nombre, email ni cuenta.
- Sin runtime de OpenClaw y sin llamadas a modelos de IA en esta primera versión. La IA queda como extensión opcional para más adelante, no como coste fijo del MVP.
- El bloque “Descubrimiento de la semana” no representa inventario en tiempo real: es una idea editorial que enlaza directamente con una búsqueda de Amazon. Amazon puede mostrar otros productos, precios y disponibilidades.
- Capa opcional server-side de Amazon Creators API en `netlify/functions/amazon-products.mjs`: las credenciales nunca llegan al navegador ni al repositorio, se limita el abuso y solo se aceptan enlaces HTTPS del marketplace solicitado.

## URLs

- Web pública: https://regalazo.xyz/
- Repositorio: https://github.com/eurogar88/ideas-para-regalos-mvp
- Panel de Netlify: https://app.netlify.com/projects/ideas-para-regalos-mvp

## GPT recuperado

La base funcional procede del GPT público Ideas Para Regalos GPT 🎁 Haz el Regalo Perfecto:

- GPT ID: g-681e4e889c888191aad9c3eb7fc11b30
- URL pública: https://chatgpt.com/g/g-681e4e889c888191aad9c3eb7fc11b30-ideas-para-regalos-gpt-haz-el-regalo-perfecto
- Configuración recuperada desde su editor: 10 ideas personalizadas, mezcla de opciones prácticas y originales, enlaces de búsqueda de Amazon por país y etiqueta de afiliación.

El GPT pedía originalmente, en una línea y separadas por comas: edad y género, relación, cosas que le gustan, presupuesto máximo, ocasión, estilo o vibra y país del comprador. El MVP conserva esas señales, añade género y las convierte en una secuencia guiada de pulsaciones para reducir la escritura. Cada elección avanza automáticamente; el paso de gustos recoge un gusto principal para mantener el flujo de un toque por pregunta.

La auditoría completa, incluida la versión inglesa relacionada y lo que todavía falta confirmar, está en docs/gpt-recovery.md.

## Arquitectura

Es una web estática sin dependencias externas:

- index.html: estructura, copy, accesibilidad y wizard.
- styles.css: diseño responsive mobile-first.
- app.js: catálogo, ranking, generación de resultados y enlaces de salida.
- catalog.js: catálogo editorial cargado de forma diferida para no bloquear el primer render de la portada.
- theme.js: alternancia de tema claro/oscuro, preferencia persistente y sincronización del color de la barra del navegador.
- netlify.toml: publicación desde la raíz, cabeceras básicas y configuración de funciones.
- netlify/functions/amazon-products.mjs: consulta segura de productos concretos y fallback controlado.
- manifest.webmanifest, sw.js, icon.svg y og-image.svg: instalación, caché del shell, identidad y preview social.
- docs/gpt-recovery.md: recuperación y límites de la configuración del GPT.
- docs/growth-playbook.md: acciones priorizadas para SEO, AEO, viralidad, PWA, medición y monetización responsable.
- docs/seo-content-calendar.md: clusters editoriales, cadencia de publicación, reglas de calidad y checklist de cada URL.
- docs/catalog-operations.md: criterios para ampliar las ideas, rotar búsquedas y consultar fichas de Amazon.
- aviso-legal/, terminos-de-uso/, privacidad/ y cookies/: textos legales de lanzamiento enlazados desde el footer.

La aplicación usa rutas relativas y no acopla la lógica al dominio, por lo que el cambio a `regalazo.xyz` no requiere reescribir la experiencia. El ranking determinista mantiene la relevancia y la trazabilidad; la función server-side opcional añade fichas vivas de Amazon sin exponer credenciales. Si algún día se añade IA, solo podrá devolver IDs de productos del catálogo permitido y motivos de recomendación. Nunca debe inventar fichas ni URLs de afiliación.

## Despliegue

La rama `main` es la fuente de la web. `netlify.toml` define la publicación estática desde la raíz y la función de Amazon. La versión reconciliada procede del despliegue manual de producción del 13 de septiembre de 2026.

El badge flotante “Powered by Netlify” está desactivado en la configuración del proyecto. No depende de tener o no un dominio propio: se puede quitar desde Netlify en cualquier momento y un cambio de dominio no lo desactiva automáticamente.

Para una prueba local, sirve la raíz con cualquier servidor estático, por ejemplo: python3 -m http.server 4173. Después abre http://localhost:4173/.

## Antes de activar IA (si algún día compensa)

Si algún día se prueba IA, primero habrá que confirmar con el propietario del GPT ejemplos reales de 2–5 conversaciones que representen el criterio deseado, preferencias editoriales y exclusiones, estado real de la etiqueta y marketplaces de Amazon, fuente y actualización de precios/productos, y un presupuesto explícito. No se activa ahora porque el objetivo del MVP es mantener el coste en cero.

## Productos concretos y escalabilidad

El catálogo editorial contiene 390 ideas y 19 enfoques. El descubrimiento combina 1.170 tipos de la [clasificación de Shopify](https://github.com/Shopify/product-taxonomy) con búsquedas abiertas ajustadas a intereses, ocasión y presupuesto. El cuestionario carga la clasificación en segundo plano desde `gift-types.js`. Se puede regenerar con `node scripts/prepare-gift-types.mjs`. La portada destaca las ocasiones de temporada automáticamente cada año y las guías conservan sus direcciones.

La función `SearchItems` consulta hasta diez candidatos por página y valida la tienda, el enlace y el precio máximo. Las búsquedas de descubrimiento también pueden recibir tipos de regalo del catálogo de Amazon. Durante la sesión, el navegador recuerda fichas y tipos ya mostrados, así como el avance por consulta. Cada tarjeta conserva una búsqueda de Amazon desde que aparece. Un rechazo de acceso activa una pausa de tres minutos y las siguientes tandas vuelven a probar al vencer.

Para activar las fichas concretas en producción, Netlify debe tener estas variables protegidas en el contexto de producción: `AMAZON_CREATORS_CLIENT_ID`, `AMAZON_CREATORS_CLIENT_SECRET`, `AMAZON_CREATORS_VERSION` y `AMAZON_PARTNER_TAG_ES` (más un `AMAZON_PARTNER_TAG_<PAÍS>` verificado para cada marketplace adicional). Tras cambiar variables hay que publicar un nuevo deploy para que la función las reciba.

## Afiliación y transparencia

Los enlaces directos y las búsquedas llevan `rel=sponsored`. Los enlaces directos proceden de la respuesta de Amazon Creators API; las búsquedas se construyen con la intención editorial y las respuestas del formulario. Amazon puede mostrar otros vendedores, variantes, precios o disponibilidad distintos. El sitio muestra la divulgación de posible comisión; la pertenencia efectiva a un programa de afiliados y el cumplimiento de sus requisitos deben validarse antes de promocionarlo ampliamente.

## SEO y rendimiento

La release incorpora clusters editoriales adicionales para hombre, mujer, adolescente, compañero de trabajo y alguien a quien se conoce poco. El hub y `llms.txt` los enlazan para facilitar descubrimiento orgánico y respuestas de asistentes sin crear páginas clonadas.

La web prioriza SEO técnico y carga rápida sin añadir dependencias ni coste variable:

- La portada tiene title, meta description, canonical, robots, Open Graph, Twitter metadata y datos estructurados WebSite/WebApplication.
- El primer contenido del selector está presente en HTML desde la respuesta inicial; JavaScript solo mejora la interacción.
- Hay contenido editorial rastreable y páginas específicas para [regalos de cumpleaños](https://regalazo.xyz/regalos-de-cumpleanos/), [regalos baratos](https://regalazo.xyz/regalos-de-cumpleanos-baratos/), [regalos por menos de 30 euros](https://regalazo.xyz/regalos-de-cumpleanos-por-menos-de-30-euros/), [regalos originales](https://regalazo.xyz/regalos-de-cumpleanos-originales/), [regalos para pareja](https://regalazo.xyz/regalos-de-cumpleanos-para-pareja/), [regalos para novia](https://regalazo.xyz/regalos-de-cumpleanos-para-novia/) y [regalos para novio](https://regalazo.xyz/regalos-de-cumpleanos-para-novio/).
- Las guías empiezan con una respuesta directa, usan preguntas completas como subtítulos y publican FAQPage + BreadcrumbList JSON-LD. El [hub de guías](https://regalazo.xyz/guias-de-regalos/) organiza clusters por persona, situación y afición, y el [calendario editorial](docs/seo-content-calendar.md) define cómo publicar y refrescar contenido útil sin páginas clonadas. `llms.txt` resume el producto, sus respuestas útiles y sus límites para facilitar el descubrimiento por sistemas de IA; no se considera una garantía de indexación.
- robots.txt y sitemap.xml están publicados en la raíz y usan `https://regalazo.xyz` como dominio canónico.
- No se cargan fuentes externas, imágenes pesadas ni librerías de UI; app.js usa defer y Netlify sirve los estáticos desde CDN. Mixpanel solo carga su SDK después de un consentimiento explícito.
- Las páginas HTML se revalidan en cada visita; CSS y JavaScript llevan versiones explícitas y se sirven con caché inmutable, de modo que una publicación nueva no queda atrapada en el shell anterior.

El dominio propio está conectado en Netlify y la propiedad `sc-domain:regalazo.xyz` ya está verificada en Google Search Console; el sitemap se ha enviado y deberá revisarse de nuevo cuando el certificado HTTPS esté activo. Las páginas SEO deben seguir creciendo con contenido útil y original, no con copias cambiando solo una palabra clave.

## Mixpanel (opt-in)

La versión pública muestra un aviso breve y no carga el SDK ni envía eventos hasta que la persona acepta la analítica. Si acepta, el SDK oficial se carga de forma dinámica contra el proyecto europeo de Mixpanel. Si rechaza o retira el consentimiento, no se envían eventos y puede volver a abrir sus preferencias desde el pie de página.

Los eventos están filtrados por una lista de propiedades permitidas: se excluyen las respuestas concretas del cuestionario (relación, género, edad, presupuesto, intereses, estilo y país), nombres, emails, texto libre y URLs compartidas. Solo se conservan métricas agregadas de uso, ruta sin parámetros, idioma, variante, posición y método de interacción necesarios para mejorar el producto.

La lista de eventos y propiedades de `growth-v6` está en `analytics.js`. `quiz_step_viewed` mide la progresión del formulario y `gift_outbound_clicked` distingue ficha, búsqueda y “Ver similares” con `linkType`. `product_share_clicked` y `product_share_completed` miden el uso al compartir un enlace, incluido el método en el segundo evento. El historial local de clics se guarda después de aceptar la analítica. Volver a aceptar después de retirarla reactiva el SDK.

La política de privacidad y la política de cookies describen el consentimiento, la carga diferida y la retirada. El token de cliente de Mixpanel vive en el bundle público, como está previsto para el SDK web; no es un secreto de servidor.

Para campañas de La Mami Hacker se puede usar una URL con atribución, sin cambiar la página indexable: `https://regalazo.xyz/?utm_source=lamamihacker&utm_medium=instagram&utm_campaign=regalazo-launch`. La portada muestra un contexto breve para ese tráfico y Mixpanel conserva únicamente esos valores de campaña permitidos.

## Licencia

MVP privado de producto. No se concede licencia de reutilización del catálogo ni de la marca por este README.
