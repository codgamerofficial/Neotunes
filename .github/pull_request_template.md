## Summary
Describe the changes made in this PR and link any related issue.

## Type of Change
- [ ] Bug fix
- [ ] Feature / UX enhancement
- [ ] Audio Engine / Background Playback / Android Native
- [ ] Documentation / Legal / CI

## Verification Checklist
- [ ] `npx tsc --noEmit --incremental false` passed with 0 errors
- [ ] `npm run lint` passed
- [ ] `npx vitest run --no-file-parallelism` passed
- [ ] `npm run build` succeeded
- [ ] If `android/` changed: `./gradlew.bat :app:compileDebugJavaWithJavac :app:lintDebug --no-daemon` passed
