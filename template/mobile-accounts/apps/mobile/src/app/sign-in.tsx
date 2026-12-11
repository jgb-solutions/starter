import { Link, Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native'
import { AuthButton } from '@/components/AuthButton'
import { Field } from '@/components/Field'
import { useAccountsT } from '@/lib/accounts-text'
import { auth } from '@/lib/auth'
import { continueWithGoogle, googleSignInAvailable } from '@/lib/google-sign-in'
import { authMessage } from '@/lib/auth-core'
import { API_URL } from '@/lib/rpc'
import { colors } from '@/theme'

/** Sign in with a username or email and a password: the same accounts as the website. */
export default function SignIn() {
  const router = useRouter()
  const t = useAccountsT()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function google() {
    setBusy(true)
    setError(null)
    const result = await continueWithGoogle()
    setBusy(false)
    // Null: the person closed Google's sheet, nothing to say.
    if (result?.ok) router.dismissTo('/')
    else if (result) setError(authMessage(t, result.code, API_URL))
  }

  async function submit() {
    setBusy(true)
    setError(null)
    const result = await auth.signIn(login, password)
    setBusy(false)
    if (result.ok) router.dismissTo('/')
    else setError(authMessage(t, result.code, API_URL))
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: t('signIn.title') }} />
        <Text style={styles.lead}>{t('signIn.description')}</Text>
        <Field
          label={t('fields.login')}
          value={login}
          onChangeText={setLogin}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
        />
        <Field
          label={t('fields.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {error ? (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <AuthButton label={t('signIn.submit')} busy={busy} onPress={() => void submit()} />
        {/* Android builds with modules/google-credential and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID only. */}
        {googleSignInAvailable ? (
          <AuthButton kind="secondary" label={t('signIn.google')} busy={busy} onPress={() => void google()} />
        ) : null}
        <Text style={styles.note}>{t('app.forgot')}</Text>
        <Text style={styles.note}>
          {t('signIn.noAccount')}{' '}
          <Link href="/sign-up" replace style={styles.link}>
            {t('signIn.createOne')}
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
