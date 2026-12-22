# MysteryBox Store — GitHub + Supabase + Cloudflare Workers

This project replaces the old sandbox ticket demo with a Mystery Box storefront and a manual bKash/Nagad payment-verification workflow.

## Included features
- Required email + password signup; full name, mobile number and delivery address are collected at registration.
- Supabase email verification (keep Confirm email enabled in Supabase Auth).
- Customer login, order history and issued-ticket history.
- Mystery Box creation, editing, stock, price, description, image URL and launch/close from Admin Panel.
- Exactly 100 pre-seeded serial numbers (`MB-000001` to `MB-000100`). Admin assigns serials to a box and enables/disables them.
- Customer submits payment method, sender number and transaction ID. Order remains `pending_verification` until admin independently checks the wallet statement and approves it.
- Approval issues one enabled, assigned, unused serial via a database function with row locking.
- Admin controls bKash/Nagad display numbers, site notice, announcement serial/date/message and publishing.

## Important payment limitation
This is **manual payment verification**, not a bKash/Nagad API or automatic gateway. A submitted transaction ID is not proof of payment. Admin must verify the amount, sender and transaction in the official wallet app before approving. Never collect wallet PINs or OTPs. For automated checkout, use an approved merchant integration.

The ticket/weekly-announcement concept may be subject to local promotion, lottery, consumer and payment-provider rules. A lawyer's informal opinion is not a formal legal clearance. Confirm the applicable requirements before accepting public payments. Make sure each Mystery Box is a real product sale and publish accurate contents/category, value, delivery, refund and fulfillment terms. This software does not certify legal compliance.

## 1. Supabase setup
1. Create a Supabase project.
2. Open **SQL Editor** and run all of `supabase/schema.sql`.
3. In **Authentication → Providers → Email**, enable Email provider and keep **Confirm email** enabled.
4. In **Authentication → URL Configuration**, set your deployed site URL and allowed redirect URLs.
5. Copy Project URL, anon/publishable key and service-role secret from Project Settings → API.

## 2. Configure Cloudflare Worker secrets
Install Node.js 18+ then run:

```bash
npm install
npx wrangler login
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

Paste the matching Supabase values when prompted. The service-role secret must stay in Cloudflare Worker secrets only. Never put it in browser code, GitHub, or a committed `.env` file.

Run locally with `npm run dev`; deploy with `npm run deploy`.

## 3. Connect GitHub
1. Create/open your GitHub repository.
2. Upload the project contents (the `public` folder, `supabase` folder, `worker.js`, `wrangler.toml`, `package.json`, and this README) to the repository root.
3. Commit and push.
4. Deploy the Worker from a trusted local environment using Wrangler. You can later add a GitHub Actions deployment workflow with a protected `CLOUDFLARE_API_TOKEN` secret.

## 4. Create the first Admin
1. Register on your deployed website using your own email and verify it.
2. Sign in once so Supabase creates your profile.
3. In Supabase → Authentication → Users, copy your user's UUID.
4. Run in Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin'
where id = 'PASTE_YOUR_AUTH_USER_UUID_HERE';
```

5. Sign out and sign in again, then open Admin.

The public registration form does not accept a role. Do not grant admin to customers.

## 5. Launch your first Mystery Box
1. In Admin → Website Settings, enter the bKash and Nagad receiving numbers and a clear site notice.
2. In Admin → Mystery Boxes, create a box, add a truthful product description, price and stock, then tick Launch.
3. In Admin → 100 Serials, assign serial numbers to that box and enable the ones you want available.
4. Customers register, select a box, send money manually, then submit sender number and transaction ID.
5. Verify payment in your official wallet app. Only then click **Approve & Issue Ticket**. The database function assigns the next available serial for that box.
6. In Admin → Announcement, set the winning serial, announcement date, message and publish status.

## Security / deployment notes
- Supabase service-role key is only read by the Worker and is never sent to the browser.
- Admin routes validate the signed-in user's database role on the server.
- RLS is enabled; customers can read only their own orders/tickets. No customer-side write policies are provided for orders, tickets, serial pool or admin settings.
- The SQL `approve_order_issue_ticket` function locks the order and serial row to prevent the same serial being issued twice.
- Before public launch, test email confirmation, concurrent orders, refunds, stock reconciliation, backups, rate limits, admin MFA and the complete order-to-delivery process. Obtain an independent security review.
