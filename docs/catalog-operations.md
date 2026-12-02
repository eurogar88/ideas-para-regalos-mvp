# Catálogo y calidad de recomendaciones

## Alcance actual

Regalazo mantiene 390 ideas base y 19 enfoques de búsqueda. Cada idea tiene un identificador estable, una consulta, un presupuesto orientativo y señales de edad, relación, ocasión e intereses. Las 30 ideas nuevas están dirigidas a Navidad, Reyes y Amigo invisible.

Amazon Creators API resuelve las intenciones a fichas concretas cuando hay acceso. Cada tarjeta conserva una búsqueda de Amazon hasta que recibe una ficha válida. La ficha añade “Ver similares” para comparar alternativas. Amazon proporciona el surtido y los precios en cada consulta.

## Regla para añadir una idea

Una idea nueva solo entra si aporta una intención de compra distinta. Antes de añadirla:

1. Debe tener un `id` nuevo y una búsqueda de Amazon que no sea una copia de otra.
2. Debe funcionar en al menos un presupuesto, edad, relación u ocasión concreta.
3. Debe explicar por qué encaja y qué conviene comprobar antes de comprar.
4. No debe afirmar precio, stock, calidad o experiencia personal que no se hayan verificado.
5. Debe poder convivir con el filtro de edad y de contexto sin producir recomendaciones incómodas.

## Cómo mantener variedad

“Ver otras ideas” prioriza familias y búsquedas distintas de las últimas mostradas, dentro del presupuesto y la edad indicados. Al agotarse las opciones válidas, puede reaparecer una familia. Las páginas de temporada se mantienen en el sitemap y sus atajos reaparecen automáticamente cada noviembre.

“Cambiar esta idea” sustituye solo esa tarjeta. Para las fichas concretas, el navegador guarda en memoria los últimos 120 identificadores por marketplace durante la sesión y una página siguiente por búsqueda. El servidor descarta esos identificadores y los repetidos de la misma tanda.

## Rotación editorial sin deploy diario

La portada rota automáticamente una idea de descubrimiento cada siete días a partir del catálogo editorial. La rotación es determinista por fecha, así que no requiere una base de datos ni una publicación manual cada mañana y evita presentar como “producto nuevo” una ficha cuyo precio o stock no se haya comprobado. Las diez ideas del selector se vuelven a consultar bajo demanda cuando la capa de Amazon está disponible; la ficha concreta, el precio y la imagen deben seguir viniendo de esa fuente autorizada.

La cadencia semanal es deliberada: da tiempo a que una idea se vea, se comparta y se mida. Si los datos demuestran que la gente vuelve con frecuencia, se puede bajar a una rotación diaria cambiando `discoveryRotationDays` en `app.js`, sin duplicar productos ni generar páginas SEO de baja calidad.

## Camino para fichas reales

La ficha concreta se obtiene bajo demanda desde `netlify/functions/amazon-products.mjs`. La función no expone credenciales, restringe el marketplace, valida el dominio del enlace y solo devuelve resultados con título, precio y URL de ficha. Las imágenes se aceptan únicamente desde hosts CDN conocidos de Amazon. El navegador muestra la hora de consulta para no presentar la información como permanente.

Cada tanda admite hasta diez consultas y dos búsquedas de continuación. El servidor valida el tope de precio, limita el ritmo de peticiones por instancia y conserva las búsquedas para las tarjetas sin candidatos. Ante un rechazo de acceso, vuelve a intentar cuando pasan tres minutos y el visitante pide más ideas.
