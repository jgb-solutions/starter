import { PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN } from '@__APP_SLUG__/core/roles'
import { Link, Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native'
import { AuthButton } from '@/components/AuthButton'
import { Field } from '@/components/Field'
import { useAccountsT } from '@/lib/accounts-text'
import { auth } from '@/lib/auth'
import { authMessage } from '@/lib/auth-core'
import { API_URL } from '@/lib/rpc'
import { colors } from '@/theme'

/** Create an account: a username and a password, an email only if the person wants one. */
export default function SignUp() {
  const router = useRouter()
  const t = useAccountsT()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    setError(null)
    const result = await auth.signUp({ username, password, ...(email.trim() ? { email } : {}) })
    setBusy(false)
    if (result.ok) router.dismissTo('/')
    else setError(authMessage(t, result.code, API_URL))
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: t('signUp.title') }} />
        <Text style={styles.lead}>{t('signUp.description')}</Text>
        <Field
          label={t('fields.username')}
          hint={t('fields.usernameHint', { min: USERNAME_MIN, max: USERNAME_MAX })}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username-new"
          textContentType="username"
          maxLength={USERNAME_MAX}
        />
        <Field
          label={t('fields.email')}
          hint={t('fields.emailHint')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field
          label={t('fields.password')}
          hint={t('fields.passwordHint', { min: PASSWORD_MIN })}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          onSubmitEditing={() => void submit()}
        />
        {error ? (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <AuthButton label={t('signUp.submit')} busy={busy} onPress={() => void submit()} />
        <Text style={styles.note}>
          {t('signUp.haveAccount')}{' '}
          <Link href="/sign-in" replace style={styles.link}>
            {t('signUp.signIn')}
          </Link>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: 24, gap: 18 },
  lead: { color: colors.muted, fontSize: 17, lineHeight: 24 },
  error: { color: '#fca5a5', fontSize: 16, lineHeight: 22 },
  note: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  link: { color: colors.brand, fontWeight: '600' },
})
