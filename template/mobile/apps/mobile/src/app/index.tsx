import { SITE } from '@__APP_SLUG__/core/site'
import { useQuery } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useT } from '@/lib/i18n'
import { API_URL, orpc } from '@/lib/rpc'
import { colors } from '@/theme'

/**
 * Home screen. Data comes from the website's RPC router through the typed client, so the app and
 * the site always agree. Replace the example items with the app's first real screen.
 */
export default function Home() {
  const t = useT()
  const items = useQuery(orpc.items.list.queryOptions())

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={items.isRefetching} onRefresh={() => void items.refetch()} />}
    >
      <Stack.Screen options={{ title: SITE.name }} />
      <Text style={styles.title}>{SITE.name}</Text>
      <Text style={styles.body}>{t('site.description')}</Text>
      <View style={styles.card}>
        {items.isError ? (
          <Text style={styles.body}>{t('app.unreachable', { url: API_URL })}</Text>
        ) : !items.data ? (
          <ActivityIndicator color={colors.brand} />
        ) : (
          <>
            <Text style={styles.heading}>{t('home.itemTotal', { count: items.data.total })}</Text>
            {items.data.latest.map((item) => (
              <Text key={item.id} style={styles.body}>
                {item.name}
              </Text>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16 },
  title: { color: colors.text, fontSize: 32, fontWeight: '900' },
  heading: { color: colors.text, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  body: { color: colors.muted, fontSize: 17, lineHeight: 24 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 20 },
})
