/**
 * The interface text in English: the source every other language follows (src/i18n.ts). Keys are
 * grouped by page or component. `{name}` is a placeholder; a { one, other } object is a plural
 * (`count` picks the form). Content from the database (items, articles…) isn't here: it is shown
 * in the language it was written in (docs/I18N.md, "Content that stays in one language").
 */
export const en = {
  site: {
    /** The site's description in each language: translate it when the project is created. */
    description: '__APP_DESCRIPTION__',
  },
  layout: {
    skipToContent: 'Skip to content',
    mainNav: 'Main',
    more: 'More',
    moreSections: 'More sections',
    close: 'Close',
    privacy: 'Privacy',
    language: 'Language',
    productOf: 'A product of',
    productOfJgb: 'A product of JGB Solutions',
    loadingPage: 'Loading page',
  },
  nav: {
    home: 'Home',
  },
  /** The mobile app's own text (apps/mobile). */
  app: {
    unreachable: "Couldn't reach {url}. Is the website running?",
  },
  home: {
    itemsHeading: 'Example items',
    itemTotal: { one: '{count} item in the database', other: '{count} items in the database' },
    itemName: 'Item name',
    addPlaceholder: 'Add an item',
    add: 'Add',
    saveFailed: 'Something went wrong.',
    emptyTitle: 'Nothing here yet',
    emptyHint: 'Add the first item above.',
  },
  privacy: {
    title: 'Privacy policy',
    description: 'What {site} collects when you visit, why, and who it is shared with.',
    lastUpdated: 'Last updated: {date}',
    intro: '{site} collects as little as possible. This page lists what is collected, why, and who it is shared with.',
    analyticsHeading: 'Analytics',
    analytics: 'Cookieless page-view statistics, without query strings. No personal profile is built.',
    errorsHeading: 'Error reports',
    errors:
      'When something goes wrong, we record technical details about the error, such as the page it happened on and the type of browser, so we can fix it. These reports don’t include your name, account, IP address or cookies.',
    languageHeading: 'Language',
    language:
      'A cookie remembers your language for a year: the one you choose, or the one your browser prefers when we switch to it. It holds only the language code.',
  },
  messages: {
    notFoundTitle: 'Page not found',
    notFoundBody: 'That page doesn’t exist, or it moved. Head back home and find your way from there.',
    errorTitle: 'Something went wrong',
    errorBody: 'Please try again in a moment.',
    home: 'Back home',
    retry: 'Try again',
  },
  share: {
    label: 'Share',
    on: 'Share on {network}',
    email: 'Share by email',
    copy: 'Copy link',
    copied: 'Link copied',
    copyPrompt: 'Copy this link:',
    more: 'More ways to share',
    copyNamed: 'Copy the link to {name}',
    copiedNamed: 'Link to {name} copied',
  },
  ads: {
    label: 'Advertisement',
  },
  pagination: {
    label: 'Pages',
    previous: 'Previous',
    next: 'Next',
    pageOf: 'Page {page} of {pages}',
  },
} as const
