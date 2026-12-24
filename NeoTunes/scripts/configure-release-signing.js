const fs = require('fs');
const path = require('path');

const gradlePath = process.argv[2] || path.join(__dirname, '..', 'android', 'app', 'build.gradle');
let txt = fs.readFileSync(gradlePath, 'utf8');

if (!txt.includes('MYAPP_RELEASE_STORE_FILE')) {
  const releaseBlock = `
        release {
            def releaseStorePath = System.getenv("MYAPP_RELEASE_STORE_FILE") ?: findProperty("MYAPP_RELEASE_STORE_FILE")
            def releaseStoreFile = releaseStorePath ? file(releaseStorePath) : null
            if (releaseStoreFile != null && releaseStoreFile.exists()) {
                storeFile releaseStoreFile
                storePassword(System.getenv("MYAPP_RELEASE_STORE_PASSWORD") ?: findProperty("MYAPP_RELEASE_STORE_PASSWORD") ?: "")
                keyAlias(System.getenv("MYAPP_RELEASE_KEY_ALIAS") ?: findProperty("MYAPP_RELEASE_KEY_ALIAS") ?: "")
                keyPassword(System.getenv("MYAPP_RELEASE_KEY_PASSWORD") ?: findProperty("MYAPP_RELEASE_KEY_PASSWORD") ?: "")
            } else {
                throw new GradleException("Release signing keystore not configured!")
            }
        }`;

  const updated = txt
    .replace(/(signingConfigs\s*\{[\s\S]*?debug\s*\{[\s\S]*?\})/, `$1${releaseBlock}`)
    .replace(/(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?signingConfig\s+)signingConfigs\.debug/, '$1signingConfigs.release');

  if (updated === txt) {
    console.error('Failed to match signingConfigs/buildTypes in', gradlePath);
    process.exit(1);
  }
  txt = updated;
  fs.writeFileSync(gradlePath, txt);
}

if (!txt.includes('MYAPP_RELEASE_STORE_FILE') || !txt.includes('signingConfigs.release')) {
  console.error('Release signing verification failed for', gradlePath);
  process.exit(1);
}

console.log('Release signing configured successfully in', gradlePath);
