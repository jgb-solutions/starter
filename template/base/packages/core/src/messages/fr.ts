import { defineCatalog } from '@jgb-solutions/kit/i18n'
import type { en } from './en'

export const fr = defineCatalog<typeof en>()({
  site: {
    // Translate when the project is created.
    description: '__APP_DESCRIPTION__',
  },
  layout: {
    skipToContent: 'Aller au contenu',
    mainNav: 'Principale',
    more: 'Plus',
    moreSections: 'Autres rubriques',
    close: 'Fermer',
    privacy: 'Confidentialité',
    language: 'Langue',
    productOf: 'Un produit de',
    productOfJgb: 'Un produit de JGB Solutions',
    loadingPage: 'Chargement de la page',
  },
  nav: {
    home: 'Accueil',
  },
  app: {
    unreachable: 'Impossible de joindre {url}. Le site est-il en marche ?',
  },
  home: {
    itemsHeading: 'Éléments d’exemple',
    itemTotal: { one: '{count} élément dans la base de données', other: '{count} éléments dans la base de données' },
    itemName: 'Nom de l’élément',
    addPlaceholder: 'Ajouter un élément',
    add: 'Ajouter',
    saveFailed: 'Une erreur s’est produite.',
    emptyTitle: 'Rien ici pour l’instant',
    emptyHint: 'Ajoutez le premier élément ci-dessus.',
  },
  privacy: {
    title: 'Politique de confidentialité',
    description: 'Ce que {site} recueille lors de votre visite, pourquoi, qui le reçoit et combien de temps nous le gardons.',
    lastUpdated: 'Dernière mise à jour : {date}',
    intro: '{site} est un service de {owner}. Cette page dit ce que nous recueillons, et pourquoi.',
    collectHeading: 'Ce que nous recueillons, et pourquoi',
    errors: 'Rapports d’erreur : des détails techniques, pour corriger les pannes.',
    deviceHeading: 'Cookies et appareil',
    device: 'Un cookie retient votre langue.',
    analyticsHeading: 'Statistiques',
    analytics: 'Nous utilisons des statistiques de pages sans cookies. Aucun profil personnel n’est constitué.',
    receiversHeading: 'Qui reçoit des données',
    receivers: 'Nos hébergeurs (diffusion, sécurité, statistiques).',
    keepHeading: 'Durée de conservation',
    keep: 'Le temps nécessaire à leur usage.',
    rightsHeading: 'Vos choix et vos droits',
    rights: 'Pour consulter, corriger ou supprimer vos données, écrivez-nous.',
    contactHeading: 'Nous joindre',
  },
  messages: {
    notFoundTitle: 'Page introuvable',
    notFoundBody: 'Cette page n’existe pas ou a été déplacée. Revenez à l’accueil pour retrouver votre chemin.',
    errorTitle: 'Une erreur s’est produite',
    errorBody: 'Veuillez réessayer dans un instant.',
    home: 'Retour à l’accueil',
    retry: 'Réessayer',
  },
  share: {
    label: 'Partager',
    on: 'Partager sur {network}',
    email: 'Partager par e-mail',
    copy: 'Copier le lien',
    copied: 'Lien copié',
    copyPrompt: 'Copiez ce lien :',
    more: 'Autres façons de partager',
    copyNamed: 'Copier le lien vers {name}',
    copiedNamed: 'Lien vers {name} copié',
  },
  ads: {
    label: 'Publicité',
  },
  pagination: {
    label: 'Pages',
    previous: 'Précédent',
    next: 'Suivant',
    pageOf: 'Page {page} sur {pages}',
  },
})
