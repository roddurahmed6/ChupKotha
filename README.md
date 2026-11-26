# চুপ কথা (Chup Kotha)

## লোকাল কম্পিউটারে চালানো
1. nodejs.org থেকে Node.js (18 বা নতুন) ইনস্টল করুন (একবারই)।
2. Zip unzip করুন। Windows: `start.bat` ডাবল-ক্লিক। Mac/Linux: `sh start.sh`।
3. ব্রাউজারে `http://localhost:3000/admin` খুললে প্রথমবার সেটআপ পেজ আসবে: ইউজারনেম, পাসওয়ার্ড (১২+ অক্ষর) দিন।
4. ঐচ্ছিক: একই পেজে Gmail ঠিকানা ও Gmail **App Password** দিলে লগইনের সময় ইমেইলে ৬ সংখ্যার OTP যাবে এবং নতুন রিকোয়েস্টের নোটিফিকেশনও আসবে। সাধারণ Gmail পাসওয়ার্ড কাজ করে না। Google Account > Security > 2-Step Verification চালু করে App passwords থেকে বানান।
ফোন নম্বর (01410218198) কল, SMS ও WhatsApp বাটনে বসানো আছে; বদলাতে `.env`-এ BUSINESS_PHONE ও BUSINESS_WHATSAPP দিন।

## সার্ভারে ডেপ্লয়
Setup পেজ শুধু ওই মেশিনেই চলে। সার্ভারে `.env.example` দেখে ADMIN_USER, ADMIN_PASSWORD, SITE_URL (https), GMAIL_USER, GMAIL_APP_PASSWORD সেট করুন। HTTPS ও DATA_DIR-এ স্থায়ী ডিস্ক ব্যবহার করুন। পাসওয়ার্ড ভুলে গেলে `data/admin.json` মুছে আবার সেটআপ করুন।

## Roles
Owner (সব, ডিলিটসহ), manager (স্ট্যাটাস বদল), viewer (শুধু দেখা)। STAFF_USERS-এ যোগ করুন (`name:password:role;...`)। OTP মালিকের ইমেইলে যায়।
