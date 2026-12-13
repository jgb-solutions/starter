import { createFileRoute } from '@tanstack/react-router'
import { shareCardResponse } from '@/server/share-cards'

/** A page's share card, drawn by this server: src/server/share-cards.ts. */
export const Route = createFileRoute('/og/$locale/$template/$slug')({
  server: {
    handlers: {
      GET: ({ params }) => shareCardResponse(params),
    },
  },
})
