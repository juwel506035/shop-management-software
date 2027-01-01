# দোকান খাতা (Next.js + Supabase)

## চালু করা
1. supabase.com এ নতুন project খুলুন।
2. SQL Editor এ `supabase/schema.sql` এর পুরোটা paste করে Run দিন (একবারই)।
3. `.env.example` কপি করে `.env.local` বানান, Project Settings থেকে URL আর anon key বসান।
   service_role key কখনো এখানে দেবেন না।
4. `npm install` তারপর `npm run dev`, ব্রাউজারে http://localhost:3000

## নিজেকে সফটওয়্যার মালিক (admin) বানানো
আগে অ্যাপে আলাদা একটা ইমেইলে অ্যাকাউন্ট খুলুন, তারপর SQL Editor এ:

    insert into platform_admins select id from auth.users where email='apnar@email.com';

এরপর `/admin` পাতায় যান।

## অনলাইনে তোলা
কোড GitHub এ push করে Vercel (বা নিজের VPS) এ দিন, একই দুইটা environment variable বসান।
Supabase > Authentication > URL Configuration এ আপনার সাইটের ঠিকানা দিন।
বিক্রি করে আয় করলে hosting এর plan এর শর্ত দেখে নিন; ফ্রি plan সব সময় ব্যবসায়িক ব্যবহারের জন্য নয়।
ফোনে: Chrome এ সাইট খুলে মেনু থেকে "Add to Home screen"।

## যা এখনো নেই
- নেট ছাড়া চলা (offline sync)
- নিজে থেকে bKash payment যাচাই (এখন আপনি মিলিয়ে অনুমোদন দেবেন) ও অটো SMS
- ক্যামেরা দিয়ে barcode scan (USB/Bluetooth scanner চলবে)
- অনেক ব্রাঞ্চ, size/color variant, batch অনুযায়ী মেয়াদ
- ভুল বিল সরাসরি বাতিল বা সম্পাদনা (ফেরত দিয়ে ঠিক করতে হয়)

## বিক্রির আগে
- একটা আলাদা test project এ আসল Supabase দিয়ে সব কাজ একবার চালিয়ে দেখুন।
- ডেটাবেসের নিয়মিত backup এর ব্যবস্থা রাখুন।
- বিক্রেতা স্ক্রিনে কেনা দাম দেখেন না, তবে প্রযুক্তি জানলে API দিয়ে দেখতে পারবেন।
- বড় দোকানে পুরনো হিসাব সব একসাথে লোড হয়; ডেটা বাড়লে তারিখ ধরে আনার ব্যবস্থা করতে হবে।
# shop-management-software
