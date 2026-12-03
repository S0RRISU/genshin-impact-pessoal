# Cloud sync deployment

Apply the Supabase migrations in order, including `202612040001_cloud_credentials.sql`, before deploying the cloud-first app.

## Environment variables

Set these in the Netlify site configuration, not in browser code or committed files:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Build/client | Public Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Build/client | Public anon key; authorization is enforced by RLS |
| `SUPABASE_URL` | Functions | Supabase project URL |
| `SUPABASE_ANON_KEY` | Functions | Public anon key used with the user's bearer JWT |
| `SUPABASE_SERVICE_ROLE_KEY` | Functions only | Scheduled multi-account sync; never expose to the client or public endpoints |
| `HOYO_CREDENTIALS_ENCRYPTION_KEY` | Functions only | Base64-encoded 32-byte AES-256-GCM key for saved HoYoLAB cookies |
| `SCHEDULED_SYNC_SECRET` | Functions only | Authenticates the internal scheduled HoYoLAB invocation |
| `SORRISU_ALLOWED_ORIGIN` | Functions | Comma-separated production origins allowed by the credential and sync endpoints |

Generate fresh random values for the encryption and scheduler keys using a trusted local password manager or secret generator. Keep the encryption key backed up securely: saved HoYoLAB sessions cannot be decrypted if it is lost or rotated.

The scheduled function runs every six hours, processes up to eight due accounts per run, and checks HoYoLAB at most once every 24 hours per account. Enka snapshots are refreshed when their stored TTL expires. Wishes remain an explicit import; their temporary `getGachaLog` authkey is never saved.

Local browser data is not automatically migrated. The app hydrates account data from Supabase after authentication.
