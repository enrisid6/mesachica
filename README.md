# La Mesa Chica

Medio editorial en React + Vite, Supabase Auth, Postgres con RLS y Storage. La portada original se conserva. Las notas ficticias siguen en `src/data.js`, ocultas salvo que `VITE_SHOW_DEMO=true`.

## Desarrollo

Node 22 o 24. Ejecutar `npm ci`, copiar `.env.example` a `.env.local`, completar la URL y la clave publicable, y ejecutar `npm run dev`. `npm run build` genera `dist/`.

Nunca colocar claves secretas o `service_role` en variables VITE. La clave publicable es pública por diseño; los permisos se aplican en Postgres.

## Base de datos

Proyecto existente: `qjwqificdwnoxaudxjda`. Las migraciones editoriales se aplicaron sobre la base existente. No ejecutar `supabase.sql` sobre esa base otra vez: es el instalador para proyectos vacíos. Las migraciones en `supabase/migrations` documentan el esquema y los cambios incrementales.

Para probar RLS: ejecutar `supabase/tests/permissions.sql` con una conexión administrativa en una sesión. Todas las cuentas y notas de prueba se revierten con ROLLBACK.

## Acceso

Ingresar desde la cabecera o `/#redaccion`. Los usuarios necesitan una cuenta de Supabase Auth con el correo confirmado, una fila en `editors`, una sesión vigente y segundo factor TOTP verificado. El primer administrador se configura desde una conexión administrativa; el panel permite agregar integrantes por UUID y cambiar roles. La creación/invitación de cuentas y recuperación de contraseña se administran en Supabase Auth.

| Rol | Acceso |
| --- | --- |
| Público | Lee notas publicadas, categorías y autores |
| Cuenta sin rol | Sin acceso a la redacción ni borradores |
| Redactor | Crea y edita sus borradores, carga imágenes propias |
| Editor | Edita, publica y despublica notas; administra categorías, autores e imágenes |
| Administrador | Todo lo anterior más integrantes y roles |

Los redactores no pueden modificar notas ya publicadas ni leer borradores ajenos. El autor técnico es inmutable. Un administrador no puede cambiar su propio rol. No hay eliminación de artículos: despublicar conserva el contenido.

## Trabajo editorial

El panel incluye archivo con búsqueda y filtro, borradores, publicación y despublicación explícita, categorías, firmas y biografías, portadas, créditos y descripción alternativa. Guardar comprueba la fila devuelta por la base y detecta ediciones concurrentes mediante `updated_at`. Las notas tienen enlaces `/#nota/UUID`.

Las nuevas portadas se almacenan en `portadas`, privado. La referencia se resuelve con la sesión del visitante y queda disponible al publicar una nota que la utiliza. Las fotos de perfil y las imágenes antiguas de `editorial` son públicas. Las URL externas conservan los permisos del proveedor original. JPG, PNG, WebP y AVIF hasta 5 MB. Cada carga genera una ruta nueva; no sobrescribe archivos anteriores. La galería permite copiar enlaces y eliminar archivos sin referencias. Postgres bloquea la eliminación de una imagen utilizada por cualquier nota.

## Vercel

Proyecto principal: `mesachica` (`prj_fZeRovxu4xOBahv7ief6zARaxNsg`). Dominio: https://mesachica-five.vercel.app. Repositorio: https://github.com/enrisid6/mesachica, rama `main`.

Variables de producción, preview y desarrollo: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (acepta clave publicable moderna). No hace falta un servidor propio. La integración Git despliega los cambios de la rama principal.

## Seguridad de la redacción

El esquema actual incluye `supabase/security/editorial.sql`. Se aplica después de las migraciones editoriales, comentarios e informes. El dominio de Supabase en las políticas de portadas debe coincidir con el del cliente y con la política de contenido en Vercel. En un proyecto nuevo, adaptar los tres antes del despliegue.

Cada integrante ingresa por Redacción y vincula su propio autenticador. El QR equivale a una credencial privada. No compartirlo ni almacenarlo en el repositorio. Los lectores conservan su acceso a los comentarios. Para recuperar un dispositivo perdido, el responsable del proyecto debe verificar la identidad de la persona por otro canal, cerrar las sesiones comprometidas y gestionar el restablecimiento del factor en Supabase Auth. El equipo debe volver a vincularlo inmediatamente tras el restablecimiento.

Los cambios de notas, roles, autores, categorías y moderación quedan registrados en `private.editorial_events`. Revisar por separado los eventos de acceso en Supabase Auth. Mantener MFA en las cuentas de administración de GitHub, Vercel, Supabase y correo.

## Programar una publicación

Aplicar `supabase/scheduling.sql` una vez después del esquema editorial. La tarea `lmc-publicar-notas` de Supabase Cron revisa cada minuto las notas pendientes y publica las vencidas, incluso después de una interrupción. El campo `scheduled_at` guarda un instante con zona horaria. La interfaz siempre muestra la hora de Buenos Aires.

En Redacción, un editor o administrador abre una nota nueva o un borrador, elige **Programar publicación**, completa el horario y confirma. En **Publicaciones → Programadas** puede editarla, reprogramarla, publicarla de inmediato o devolverla a borrador. Un redactor conserva la lectura de sus propias notas programadas. Solo quien puede publicar puede cambiar el contenido aprobado.

La portada y los informes habilitados se vuelven accesibles al publicarse la nota. Para comprobar las reglas, ejecutar `supabase/tests/permissions.sql` en una sesión de pruebas, que revierte todos los datos temporales. Las conversiones horarias se prueban con `node --test tests/scheduling.test.mjs`.

## Fuentes consultadas

En Redacción, debajo del texto, **Agregar fuente** permite incluir una referencia escrita, un enlace o ambos. Las flechas cambian el orden. **Quitar** elimina una fila al guardar. Las fuentes se muestran al final de la nota publicada, antes del informe PDF y los comentarios. En una nota sin referencias se omite el apartado. Incluir únicamente datos aptos para publicación.

Aplicar `supabase/article_sources.sql` antes del despliegue del editor. La lista ordenada se guarda en `articles.sources` y hereda los permisos, la programación y el control de ediciones simultáneas. Ejecutar `node --test tests/sources.test.mjs` para comprobar enlaces y referencias. La prueba de base en `supabase/tests/permissions.sql` también comprueba la visibilidad después de la publicación automática.

## Rotación de frases

Cada bloque de texto editorial tiene diez variantes en `src/editorialCopy.js`. Al cargar el documento se elige una versión por bloque. La navegación, los cambios de sección y el refresco automático de las noticias conservan la selección. Cada grupo mantiene juntos sus textos relacionados, como el título y la bajada.

El navegador guarda únicamente el orden de las variantes bajo `lmc.editions.v1`. Si el almacenamiento local falla, se usa el de la pestaña. Si ambos están bloqueados, la selección es aleatoria sin memoria entre recargas. Ejecutar `node --test tests/editionCycle.test.js` para comprobar los ciclos.
