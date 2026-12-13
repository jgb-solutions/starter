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
    description: 'Qué datos recoge {site} cuando lo visitas, por qué, y con quién se comparten.',
    lastUpdated: 'Última actualización: {date}',
    intro: '{site} recoge lo mínimo posible. Esta página explica qué se recoge, por qué y con quién se comparte.',
    analyticsHeading: 'Analítica',
    analytics: 'Estadísticas de visitas sin cookies y sin parámetros de la URL. No se crea ningún perfil personal.',
    errorsHeading: 'Informes de errores',
    errors:
      'Cuando algo falla, guardamos detalles técnicos del error, como la página en la que ocurrió y el tipo de navegador, para poder corregirlo. Estos informes no incluyen tu nombre, tu cuenta, tu dirección IP ni tus cookies.',
    languageHeading: 'Idioma',
    language:
      'Una cookie recuerda tu idioma durante un año: el que eliges o el de tu navegador cuando cambiamos a él. Solo guarda el código del idioma.',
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
