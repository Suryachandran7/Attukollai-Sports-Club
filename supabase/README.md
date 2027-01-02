# ATK FC tournament and WhatsApp setup

Apply the versioned migrations in `supabase/migrations` in timestamp order. Do not paste the attached full setup script over an existing database: it drops the four-argument `register_team` function and assumes it owns the schema. The migrations here extend the current tables and keep existing records and RLS policies.

## Compatibility choices

- `teams.payment_method`, `payment_status`, and `entry_fee` remain available. Payment method, UPI transaction reference, and receipt flag are also stored in `team_contacts.pay_method`, `pay_ref`, and `paid`; triggers keep the two representations aligned. Razorpay order/payment IDs are stored on the team contact.
- `matches.photo_url` is the app-facing database column; the UI aliases it to `squad_photo_url`. The compatibility migration also keeps `squad_photo_url` synchronized for older app installations. Both `match-squad-photos` and `match-photos` buckets are retained.
- Registration player names are optional; `team_contacts.players` may store an initial roster but is not required for entry. Match lineups are stored independently per fixture in `matches.team_a_players` and `matches.team_b_players`, with separate `team_a_photo_url` and `team_b_photo_url` fields. Apply `20270102180000_match_specific_squads.sql` and `20270102190000_optional_registration_players.sql` before using these fields.
- Database notifications use `x-atk-secret`, as in the supplied SQL. The Edge Function also accepts the existing `x-whatsapp-webhook-secret` header. The secret is stored in the private `private.settings` table and checked through a service-role-only function. The supplied bot URL typo is corrected to the project URL already used by the app.
- The WhatsApp Edge Function accepts the lowercase/interactive command protocol as well as existing uppercase commands. Browser administration continues to use the signed-in `is_admin()` check and existing RLS policies.

## Edge Function configuration

Deploy `supabase/functions/whatsapp` with the Supabase CLI. Set these Edge Function secrets:

- `WHATSAPP_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_VERIFY_TOKEN`
- `WHATSAPP_APP_SECRET` (required to verify Meta webhook POST signatures)
- `WHATSAPP_ADMIN_NUMBER` (international digits, without `+`)

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the function. `supabase/config.toml` disables JWT verification for this public Meta webhook; database-originated notifications are instead authenticated by the private `x-atk-secret`. Keep the Meta and database webhook secrets private.

The database notification trigger sends new-team alerts automatically after the migrations are applied. WhatsApp squad images can be assigned to either side with captions such as `R64-1 A` and `R64-1 B`; a caption without a side continues to save a legacy match photo. A UPI registration opens the club's UPI intent and requires the payer's 12-digit transaction reference; payment is still verified manually by an administrator before marking the team paid.

## Razorpay card checkout

Apply `20270102170000_razorpay_checkout.sql` after the compatibility migration. Deploy `supabase/functions/razorpay` and configure these Supabase Edge Function secrets:

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`

Use Razorpay test credentials in staging. The secret key is used only by the Edge Function to create ₹500 orders and verify the payment signature and captured payment with Razorpay's API. Do not expose it as a `VITE_` variable. The browser checkout receives only the public key ID from the Edge Function. UPI QR, card checkout, and cash remain separate choices; manual UPI/cash receipt still needs administrator verification.
