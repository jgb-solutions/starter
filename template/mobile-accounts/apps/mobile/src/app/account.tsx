import { localizedPath } from '@__APP_SLUG__/core/locales'
import { SITE } from '@__APP_SLUG__/core/site'
import { Stack, useRouter } from 'expo-router'
import * as Linking from 'expo-linking'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { AuthButton } from '@/components/AuthButton'
import { useAccountsT } from '@/lib/accounts-text'
import { signOut, useSession } from '@/lib/auth'
import { authMessage } from '@/lib/auth-core'
import { useI18n } from '@/lib/i18n'
import { connectGoogle, googleSignInAvailable } from '@/lib/google-sign-in'
import { API_URL } from '@/lib/rpc'
import { colors } from '@/theme'

/**
 * The signed-in person's account: who they are, Connect Google (Android builds with the module), and
 * sign out. Passwords and passkeys are managed on the website's account page for now (passkeys in the
 * app need its signing set up first).
 */
export default function Account() {
  const session = useSession()
  const t = useAccountsT()
  const { locale } = useI18n()
  const router = useRouter()
  const [googleNote, setGoogleNote] = useState<string | null>(null)
  // Signed out (or still loading): nothing to show; the header's button leads to sign-in.
  if (session.status !== 'in') return null
  const { user } = session

  const rows: [string, string][] = [
    [t('account.username'), user.username],
    ...(user.email ? ([[t('account.email'), user.email]] as [string, string][]) : []),
    [t('account.role'), t(`roles.${user.role}`)],
  ]

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: t('account.title') }} />
      <View style={styles.card}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>
        ))}
      </View>
      {/* Connect Google: afterwards "Continue with Google" signs into this account (Android builds with the module). */}
      {googleSignInAvailable ? (
        <AuthButton
          kind="secondary"
          label={t('account.connectGoogle')}
          onPress={() =>
            void connectGoogle().then((result) => {
              if (result) setGoogleNote(result.ok ? t('account.googleJustConnected') : authMessage(t, result.code, API_URL))
            })
          }
        />
      ) : null}
      {googleNote ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.note}>
          {googleNote}
        </Text>
      ) : null}
      <AuthButton
        kind="secondary"
        label={t('account.changePassword')}
        onPress={() => void Linking.openURL(`${SITE.url}${localizedPath('/account', locale)}`)}
      />
      {/* Quiet, at the bottom, as on the website's account page: signing out isn't the screen's main action. */}
      <AuthButton
        kind="secondary"
        label={t('account.signOut')}
        onPress={() => {
          router.dismissTo('/')
          void signOut()
        }}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 14 },
  row: { gap: 2 },
  label: { color: colors.muted, fontSize: 14 },
  value: { color: colors.text, fontSize: 18, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 15, lineHeight: 22 },
})
