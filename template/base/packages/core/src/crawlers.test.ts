import { describe, expect, it } from 'bun:test'
import { isSeoToolBot, robotsGroups, robotsRulesFor, SEO_TOOL_BOTS } from './crawlers'

const sample = `# A comment
User-agent: AhrefsBot
User-agent: SemrushBot
Disallow: /

User-agent: *
Allow: /

Sitemap: https://example.com/sitemap.xml
`

describe('robotsGroups and robotsRulesFor', () => {
  it('groups consecutive user agents with their rules', () => {
    expect(robotsGroups(sample)).toEqual([
      { agents: ['AhrefsBot', 'SemrushBot'], rules: ['Disallow: /'] },
      { agents: ['*'], rules: ['Allow: /'] },
    ])
  })

  it("gives a named agent its own group's rules, and anyone else the catch-all's", () => {
    expect(robotsRulesFor(sample, 'semrushbot')).toEqual(['Disallow: /'])
    expect(robotsRulesFor(sample, 'Googlebot')).toEqual(['Allow: /'])
  })
})

describe('isSeoToolBot', () => {
  it('matches the SEO tools, variants included, case-insensitively', () => {
    expect(isSeoToolBot('Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)')).toBe(true)
    expect(isSeoToolBot('Mozilla/5.0 (compatible; SemrushBot-BA; +http://www.semrush.com/bot.html)')).toBe(true)
    expect(isSeoToolBot('mozilla/5.0 (compatible; mj12bot/v1.4.8)')).toBe(true)
  })

  it('leaves search engines, AI search bots and people alone', () => {
    expect(isSeoToolBot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(false)
    expect(isSeoToolBot('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)')).toBe(false)
    expect(isSeoToolBot('Mozilla/5.0 (compatible; OAI-SearchBot/1.0)')).toBe(false)
    expect(isSeoToolBot('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36')).toBe(false)
    expect(isSeoToolBot(null)).toBe(false)
  })
})

it('lists each SEO tool once', () => {
  expect(new Set(SEO_TOOL_BOTS.map((name) => name.toLowerCase())).size).toBe(SEO_TOOL_BOTS.length)
})
