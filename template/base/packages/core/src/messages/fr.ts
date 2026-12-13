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
    description: 'Ce que {site} collecte lors de votre visite, pourquoi, et avec qui ces données sont partagées.',
    lastUpdated: 'Dernière mise à jour : {date}',
    intro: '{site} collecte le strict minimum. Cette page détaille ce qui est collecté, pourquoi, et avec qui c’est partagé.',
    analyticsHeading: 'Statistiques de fréquentation',
    analytics: 'Statistiques de pages vues sans cookie et sans paramètres d’URL. Aucun profil personnel n’est constitué.',
    errorsHeading: 'Rapports d’erreurs',
    errors:
      'Quand quelque chose ne fonctionne pas, nous enregistrons des détails techniques sur l’erreur, comme la page concernée et le type de navigateur, afin de la corriger. Ces rapports ne contiennent ni votre nom, ni votre compte, ni votre adresse IP, ni vos cookies.',
    languageHeading: 'Langue',
    language:
      'Un cookie mémorise votre langue pendant un an : celle que vous choisissez, ou celle de votre navigateur quand nous passons à celle-ci. Il ne contient que le code de la langue.',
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
