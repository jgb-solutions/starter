import { useId } from 'react'
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { colors } from '@/theme'

/** A labelled text field with an optional hint. The label is the field's accessible name. */
export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  const id = useId()
  return (
    <View style={styles.field}>
      <Text nativeID={id} style={styles.label}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        accessibilityHint={hint}
        placeholderTextColor={colors.muted}
        style={styles.input}
        {...input}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { color: colors.text, fontSize: 16, fontWeight: '600' },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.muted,
    paddingHorizontal: 14,
    color: colors.text,
    backgroundColor: colors.page,
    fontSize: 17,
  },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 20 },
})
