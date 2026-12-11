import { StartClient } from '@tanstack/react-start/client'
import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { startErrorReporting } from './lib/error-reporting'
import { reloadOnMissingBuildFile } from './lib/new-build'

startErrorReporting()
// A tab left open across a deploy loads the new build instead of failing (lib/new-build.ts).
reloadOnMissingBuildFile()

hydrateRoot(
  document,
  <StrictMode>
    <StartClient />
  </StrictMode>,
)
