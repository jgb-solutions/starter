import { Link } from 'expo-router'
import { Pressable, StyleSheet, Text } from 'react-native'
import { useAccountsT } from '@/lib/accounts-text'
import { useSession } from '@/lib/auth'
import { colors } from '@/theme'

/** The header's way in: "Sign in" when signed out, the person's username when signed in. */
export function AccountButton() {
  const session = useSession()
  const t = useAccountsT()
  if (session.status === 'loading') return null
  const signedIn = session.status === 'in'
  return (
    <Link href={signedIn ? '/account' : '/sign-in'} asChild>
      <Pressable accessibilityRole="button" hitSlop={8}>
        <Text style={styles.text}>{signedIn ? session.user.username : t('signIn.title')}</Text>
      </Pressable>
    </Link>
  )
}

const styles = StyleSheet.create({
  text: { color: colors.brand, fontSize: 17, fontWeight: '600' },
})
