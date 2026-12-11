import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native'
import { colors } from '@/theme'

/** The screen's main action (filled) or a secondary one (outlined). Shows a spinner while busy. */
export function AuthButton({
  label,
  onPress,
  busy = false,
  kind = 'primary',
}: {
  label: string
  onPress: () => void
  busy?: boolean
  kind?: 'primary' | 'secondary'
}) {
  const primary = kind === 'primary'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, primary ? styles.primary : styles.secondary, pressed && styles.pressed]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? colors.page : colors.text} />
      ) : (
        <Text style={[styles.label, { color: primary ? colors.page : colors.text }]}>{label}</Text>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primary: { backgroundColor: colors.brand },
  secondary: { borderWidth: 1, borderColor: colors.muted },
  pressed: { opacity: 0.8 },
  label: { fontSize: 17, fontWeight: '700' },
})
