import { defineCatalog } from '@jgb-solutions/kit/i18n'
import type { en } from './en'

export const es = defineCatalog<typeof en>()({
  site: {
    // Translate when the project is created.
    description: '__APP_DESCRIPTION__',
  },
  layout: {
    skipToContent: 'Saltar al contenido',
    mainNav: 'Principal',
    more: 'Más',
    moreSections: 'Más secciones',
    close: 'Cerrar',
    privacy: 'Privacidad',
    language: 'Idioma',
    productOf: 'Un producto de',
    productOfJgb: 'Un producto de JGB Solutions',
    loadingPage: 'Cargando la página',
  },
  nav: {
    home: 'Inicio',
  },
  app: {
    unreachable: 'No se pudo conectar con {url}. ¿Está en marcha el sitio web?',
  },
  home: {
    itemsHeading: 'Elementos de ejemplo',
    itemTotal: { one: '{count} elemento en la base de datos', other: '{count} elementos en la base de datos' },
    itemName: 'Nombre del elemento',
    addPlaceholder: 'Añadir un elemento',
    add: 'Añadir',
    saveFailed: 'Algo salió mal.',
    emptyTitle: 'Aún no hay nada aquí',
    emptyHint: 'Añade el primer elemento arriba.',
  },
  privacy: {
    title: 'Política de privacidad',
    description: 'Qué recoge {site} cuando lo visitas, por qué, quién lo recibe y cuánto tiempo lo guardamos.',
    lastUpdated: 'Última actualización: {date}',
    intro: '{site} es un servicio de {owner}. Esta página dice qué recogemos y por qué.',
    collectHeading: 'Qué recogemos y por qué',
    errors: 'Informes de errores: detalles técnicos para corregir fallos.',
    deviceHeading: 'Cookies y tu dispositivo',
    device: 'Una cookie recuerda tu idioma.',
    analyticsHeading: 'Estadísticas',
    analytics: 'Usamos estadísticas de páginas sin cookies. No se crea ningún perfil personal.',
    receiversHeading: 'Quién recibe datos',
    receivers: 'Nuestros proveedores de alojamiento (entrega, seguridad, estadísticas).',
    keepHeading: 'Cuánto tiempo los guardamos',
    keep: 'El tiempo que requiera su finalidad.',
    rightsHeading: 'Tus opciones y derechos',
    rights: 'Para consultar, corregir o eliminar tus datos, escríbenos.',
    contactHeading: 'Contacto',
  },
  messages: {
    notFoundTitle: 'Página no encontrada',
    notFoundBody: 'Esa página no existe o se ha movido. Vuelve al inicio y busca desde allí.',
    errorTitle: 'Algo salió mal',
    errorBody: 'Inténtalo de nuevo en un momento.',
    home: 'Volver al inicio',
    retry: 'Reintentar',
  },
  share: {
    label: 'Compartir',
    on: 'Compartir en {network}',
    email: 'Compartir por correo electrónico',
    copy: 'Copiar enlace',
    copied: 'Enlace copiado',
    copyPrompt: 'Copia este enlace:',
    more: 'Más formas de compartir',
    copyNamed: 'Copiar el enlace a {name}',
    copiedNamed: 'Enlace a {name} copiado',
  },
  ads: {
    label: 'Publicidad',
  },
  pagination: {
    label: 'Páginas',
    previous: 'Anterior',
    next: 'Siguiente',
    pageOf: 'Página {page} de {pages}',
  },
})
