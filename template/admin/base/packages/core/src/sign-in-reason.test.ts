import { describe, expect, it } from 'bun:test'
import { createTranslator } from '@jgb-solutions/kit/i18n'
import { accountsEn } from './messages/accounts/en'
import { signInReason } from './sign-in-reason'
import { doneAction, signInReasonText } from './sign-in-text'

const t = createTranslator('en', accountsEn)

describe('sign-in reasons', () => {
  it('accepts only listed reasons, never words from the URL', () => {
    expect(signInReason('account')).toBe('account')
    expect(signInReason('Your account was hacked')).toBeUndefined()
    expect(signInReason('toString')).toBeUndefined()
    expect(signInReason(undefined)).toBeUndefined()
  })

  it('has a notice for every reason', () => {
    expect(signInReasonText(t, 'account')).toBe('Sign in to see your account.')
    expect(signInReasonText(t, 'admin')).toBe('Sign in to open the admin panel.')
  })

  it('accepts only listed done actions', () => {
    expect(doneAction('signed-in')).toBe('signed-in')
    expect(doneAction('hacked')).toBeUndefined()
    expect(doneAction('toString')).toBeUndefined()
    expect(doneAction(undefined)).toBeUndefined()
  })
})
