# MysteryBox Customer + Admin Portal

এই প্রজেক্টটি আপনার দেওয়া Login, My Account, Admin Orders, Customers এবং Website Settings স্ক্রিনশটের dark navy + gold ডিজাইন অনুসরণ করে তৈরি করা React/Vite starter website। Backend হিসেবে Supabase Auth ও PostgreSQL ব্যবহার করে।

## 1) Supabase সেটআপ
1. https://supabase.com এ project তৈরি করুন।
2. Project > SQL Editor খুলে `supabase/schema.sql` সম্পূর্ণ রান করুন।
3. Project Settings > API থেকে Project URL এবং anon/publishable key নিন।
4. `.env.example` কপি করে `.env` নামে রাখুন এবং মান বসান:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Supabase Authentication > URL Configuration-এ আপনার deployed website URL এবং local `http://localhost:5173` Redirect URL যোগ করুন।

## 2) লোকাল রান
```bash
npm install
cp .env.example .env
# .env-এ Supabase URL ও key বসান
npm run dev
```
তারপর browser-এ `http://localhost:5173` খুলুন।

## 3) নিজের account-কে Admin করুন
1. ওয়েবসাইটে Register করে নিজের account তৈরি করুন।
2. Supabase Dashboard > Authentication > Users থেকে নিজের user UUID কপি করুন।
3. SQL Editor-এ চালান:
```sql
update public.profiles
set role = 'admin'
where id = 'YOUR-USER-UUID';
```
4. Logout করে আবার Login করুন। `/admin` পেজে Admin Control Panel পাবেন।

## 4) GitHub + Vercel deploy
1. GitHub-এ নতুন repository তৈরি করে এই project-এর সব ফাইল push করুন।
2. Vercel-এ `Add New > Project` থেকে GitHub repository import করুন।
3. Framework: Vite, Build command: `npm run build`, Output directory: `dist`।
4. Vercel Project Settings > Environment Variables-এ Supabase URL এবং anon key যোগ করুন।
5. Deploy করুন। Supabase Auth URL Configuration-এ Vercel domain যোগ করুন।

## বর্তমান ফিচার
- Email/password registration, login, password reset email
- Customer account profile ও order history
- Admin overview: customer, order ও paid order count
- Mystery box create ও draft থেকে live launch
- Orders/payment list; admin manual payment verify (paid) বা reject
- Customer list
- bKash/Nagad নম্বর ও website notice settings
- Supabase Row Level Security policies

## গুরুত্বপূর্ণ
- এই সংস্করণে bKash/Nagad payment gateway স্বয়ংক্রিয়ভাবে যুক্ত নয়। Customer payment করে transaction ID দিলে order insert flow যোগ করার জন্য আলাদা checkout form লাগবে; admin এখানে manual verification করে।
- `anon` key frontend-এ ব্যবহার করা স্বাভাবিক; **service_role key কখনো frontend বা GitHub-এ দেবেন না**।
- Admin role শুধু trusted account-কে দিন। Public registration থেকে role পরিবর্তনের অনুমতি নেই।
- Screenshot অনুযায়ী customer order display ও admin verification UI আছে; ticket allocation, 1st–5th prize draw, automated payment API এবং winner selection এখনো implement করা হয়নি।
