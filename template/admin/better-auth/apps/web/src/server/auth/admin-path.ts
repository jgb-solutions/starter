/** The admin panel's page addresses, in any capitals and under any language prefix, however written. */
export function isAdminPath(pathname: string): boolean {
  // Each ASCII escape on its own, so one broken escape elsewhere can't keep the others from being read
  // (the router decodes what it can).
  const path = pathname.replace(/%([0-7][0-9a-f])/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
  return /^(\/[a-z]{2})?\/admin(\/|$)/.test(path.replace(/\/{2,}/g, '/').toLowerCase())
}
