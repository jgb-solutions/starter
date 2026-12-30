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
    description: 'What {site} collects when you visit, why, who receives it and how long we keep it.',
    lastUpdated: 'Last updated: {date}',
    intro: '{site} is run by {owner}. This page says what we collect, and why.',
    collectHeading: 'What we collect, and why',
    errors: 'Error reports: technical details, to fix faults.',
    deviceHeading: 'Cookies and your device',
    device: 'A cookie remembers your language.',
    analyticsHeading: 'Analytics',
    analytics: 'We use cookieless page statistics. No personal profile is built.',
    receiversHeading: 'Who receives data',
    receivers: 'Our hosting providers (delivery, security, statistics).',
    keepHeading: 'How long we keep it',
    keep: 'As long as needed for its purpose.',
    rightsHeading: 'Your choices and rights',
    rights: 'To ask to see, correct or delete your data, email us.',
    contactHeading: 'Contact',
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
