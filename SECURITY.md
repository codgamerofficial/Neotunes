# Security Policy

## Supported Versions

Only the latest code on the `main` branch (`v1.0.x`) receives security updates and fixes.

## Privacy & Client Security Architecture

- Zero third-party advertising SDKs or behavioral tracking libraries are bundled.
- Android builds enforce `android:usesCleartextTraffic="false"`, `android:allowBackup="false"`, and `allowMixedContent: false`.
- Optional account data uses encrypted HTTPS transport and Supabase Row Level Security (RLS), with user-initiated deletion available at `/delete-account`.
- All API secrets (Amazon Bedrock, Spotify Client Secret, Supabase Service Role, Upstash tokens) remain strictly server-side in Route Handlers and are never exposed to client bundles.

## Reporting a Vulnerability

If you discover a security vulnerability in NeoTunes, please report it responsibly:

- **Email**: `support@neotunes.app` (or `security@neotunes.org`)
- **GitHub**: Open a private Security Advisory on [`codgamerofficial/Neotunes`](https://github.com/codgamerofficial/Neotunes/security/advisories)
- Please include reproduction steps, affected files/routes, and impact assessment.
- **Do not** disclose zero-day vulnerabilities in public GitHub issues prior to coordinated remediation.
