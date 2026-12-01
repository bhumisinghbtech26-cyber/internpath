# Security policy

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting feature for this repository when it is enabled. If that feature is unavailable, contact the repository owner privately. Do not disclose credentials, private student data, or an exploitable vulnerability in a public issue.

## Credential handling

Never commit `.env.local`, service-role keys, access tokens, or real student data. The browser may contain only the Supabase publishable/anon key. Keep privileged operations in a trusted server environment.
