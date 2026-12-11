# Mobile app (Expo)

iOS and Android app built with Expo and Expo Router. Shares code with the website through `packages/core`.

```bash
bun run dev:mobile      # from the root: starts Expo (press i for iOS Simulator, a for Android)
bun run typecheck       # from apps/mobile
```

- Screens live in `src/app` (file-based routes, like the website).
- Before designing a screen: load `expo-native-ui`, `expo-ui`, `expo-design-system` and `vercel-react-native-skills`, follow Material 3 on Android and Apple's Human Interface Guidelines on iOS, and find 2 or 3 Dribbble references for it. Name them in the pull request with the device screenshots (the root `CLAUDE.md`, "The quality bar").
- Languages: the app follows the phone's language (English, French and Spanish, from `packages/core/src/locales.ts`), with the website's catalogs from `packages/core/src/messages`, so both say the same words. `const t = useT()` (`src/lib/i18n.ts`), then `t('home.add')`; never hard-code a visible string. `app.json`'s `expo-localization` plugin lists the four, so iOS Settings and Android 13+ offer a per-app language. Words only the app needs go in the `app` group of the website's catalogs.
- Put logic both apps need in `packages/core`, never copy it.
- **Local native builds** (`expo run:android`, `expo run:ios`, `expo prebuild`, Gradle, the emulator) are heavy: run one at a time, and on a small machine cap Gradle's memory in `$GRADLE_USER_HOME/gradle.properties` (for example `org.gradle.daemon=false`, `org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=768m`, `org.gradle.workers.max=3`) and native compiles with `CMAKE_BUILD_PARALLEL_LEVEL=4`. Store builds run on EAS, not on your machine.
- Before the first store build: set real icons in `assets/images`, check `bundleIdentifier` / `package` in `app.json`, and set up EAS (`bunx eas-cli build:configure`).

Publishing skills are added when needed: `bunx skills add expo/skills -s eas-update -s eas-app-stores -a claude-code` (also `expo-dev-client`, `expo-overview`, `expo-project-structure`). For motion, `expo-animation` (the project's approved motion patterns win over its "Reanimated always"); to port a web screen, `expo-web-to-native` (use its mapping tables; don't install the global tools it asks for).
