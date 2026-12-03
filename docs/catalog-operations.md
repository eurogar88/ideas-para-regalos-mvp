# Catálogo y calidad de recomendaciones

## Alcance actual

Regalazo mantiene 390 ideas editoriales y 19 enfoques de búsqueda, incluidas 30 ideas para Navidad, Reyes y Amigo invisible. Cada idea editorial tiene un identificador estable, una consulta, un presupuesto orientativo y señales de edad, relación, ocasión e intereses.

En una tanda habitual, cuatro de las diez tarjetas exploran fuera del catálogo editorial. Tres buscan tipos concretos de regalo según los intereses, la edad, la ocasión y el tope de gasto. La cuarta abre una consulta más amplia que puede encontrar tipos adicionales. Se pueden usar las búsquedas desde que aparecen las tarjetas. El tope de estas búsquedas es una preferencia de precio.

Los tipos concretos proceden de la versión 2026-08 de [Shopify Standard Product Taxonomy](https://github.com/Shopify/product-taxonomy). La versión compilada en cinco idiomas se guarda en `gift-types.js` con su licencia MIT. Para regenerar los datos se ejecuta `node scripts/prepare-gift-types.mjs`. Las fichas de Amazon se consultan bajo demanda y las búsquedas afiliadas llevan al surtido vigente de la tienda.

Amazon Creators API resuelve las intenciones a fichas concretas cuando hay acceso. Cada tarjeta conserva una búsqueda de Amazon hasta que recibe una ficha válida. La ficha añade “Ver similares” para comparar alternativas. Amazon proporciona el surtido y los precios en cada consulta.

## Regla para añadir una idea

Una idea nueva solo entra si aporta una intención de compra distinta. Antes de añadirla:

1. Debe tener un `id` nuevo y una búsqueda de Amazon que no sea una copia de otra.
2. Debe funcionar en al menos un presupuesto, edad, relación u ocasión concreta.
3. Debe explicar por qué encaja y qué conviene comprobar antes de comprar.
4. No debe afirmar precio, stock, calidad o experiencia personal que no se hayan verificado.
5. Debe poder convivir con el filtro de edad y de contexto sin producir recomendaciones incómodas.

## Cómo mantener variedad

“Ver otras ideas” prioriza tipos y búsquedas distintos de los últimos mostrados, dentro del presupuesto y la edad indicados. Al agotarse las opciones válidas, puede reaparecer un tipo. Las páginas de temporada se mantienen en el sitemap y sus atajos reaparecen automáticamente cada noviembre.

“Cambiar esta idea” sustituye solo esa tarjeta. Para las fichas concretas, el navegador guarda en memoria hasta 120 identificadores de producto y 80 tipos de Amazon por marketplace durante la sesión, además de la página siguiente por búsqueda. El servidor descarta esas coincidencias y los duplicados de la misma tanda.

## Rotación editorial sin deploy diario

La portada rota automáticamente una idea de descubrimiento cada siete días a partir del catálogo editorial. La rotación es determinista por fecha, así que no requiere una base de datos ni una publicación manual cada mañana y evita presentar como “producto nuevo” una ficha cuyo precio o stock no se haya comprobado. Las diez ideas del selector se vuelven a consultar bajo demanda cuando la capa de Amazon está disponible; la ficha concreta, el precio y la imagen deben seguir viniendo de esa fuente autorizada.

La cadencia semanal es deliberada: da tiempo a que una idea se vea, se comparta y se mida. Si los datos demuestran que la gente vuelve con frecuencia, se puede bajar a una rotación diaria cambiando `discoveryRotationDays` en `app.js`, sin duplicar productos ni generar páginas SEO de baja calidad.

## Camino para fichas reales

La ficha concreta se obtiene bajo demanda desde `netlify/functions/amazon-products.mjs`. La función no expone credenciales, restringe el marketplace, valida el dominio del enlace y solo devuelve resultados con título, precio y URL de ficha. Las imágenes se aceptan únicamente desde hosts CDN conocidos de Amazon. El navegador muestra la hora de consulta para no presentar la información como permanente.

Cada tanda admite hasta diez consultas y dos búsquedas de continuación. El servidor valida el tope de precio, limita el ritmo de peticiones por instancia y conserva las búsquedas para las tarjetas sin candidatos. Ante un rechazo de acceso, vuelve a intentar cuando pasan tres minutos y el visitante pide más ideas.
