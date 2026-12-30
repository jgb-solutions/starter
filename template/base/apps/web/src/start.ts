import { forTheLog } from '@jgb-solutions/kit/log'
import { isNotFound, isRedirect } from '@tanstack/react-router'
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { forThePage, isFault } from './server/errors'

/**
 * Every server function's unexpected error: written in the server's log, where Start leaves no trace of it, while the browser gets one plain
 * sentence. Start would send it the error's own message.
 */
const plainErrors = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    if (error instanceof Response || isRedirect(error) || isNotFound(error)) throw error
    if (isFault(error)) console.error('server function failed:', forTheLog(error))
    throw forThePage(error)
  }
})

export const startInstance = createStart(() => ({
  // Start's own guard against calls from other sites. It adds it by itself only where there is no such file, so it has to stay here.
  requestMiddleware: [createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })],
  functionMiddleware: [plainErrors],
}))
