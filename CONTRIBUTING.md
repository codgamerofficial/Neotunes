# Contributing to NeoTunes

Thank you for your interest in contributing to NeoTunes! Please review our [Code of Conduct](CODE_OF_CONDUCT.md) and these development guidelines before opening a pull request.

## Development Guidelines

1. **Branching Strategy**: Create focused branches from `main` using `feature/<name>` or `fix/<name>`.
2. **Type Safety & Linting**:
   - TypeScript must pass `npx tsc --noEmit --incremental false` with **0 errors**.
   - Code must pass `npm run lint`.
3. **Architecture Rules**:
   - Preserve the unified playback coordination through `NeoAudioGraph` and `YouTubePlayer` without creating duplicate competing audio loops.
   - Keep track models normalized using canonical fields (`id`, `sourceId`, normalized title/artist keys).
   - Never commit `.env`, `.env.local`, keystores (`.jks`), or API credentials.
4. **Testing**:
   - Run the unit/integration suite before submitting: `npx vitest run --no-file-parallelism`
   - Run a production build check: `npm run build`
   - If modifying files in `android/`, verify compilation & lint:
     ```powershell
     cd android
     .\gradlew.bat :app:compileDebugJavaWithJavac :app:lintDebug --no-daemon
     ```
5. **Pull Requests**: Submit PRs targeting `main` using our PR template with clear testing notes and screenshots for UI changes.
