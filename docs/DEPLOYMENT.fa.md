# راهنمای نصب پنل یارا روی سرور مجازی ایرانی

این راهنما پنل را روی یک سرور مجازی ایرانی، با دامنه و HTTPS، نصب می‌کند. نتیجه نهایی این دو آدرس است:
- `https://panel.example.com/admin` برای تیم پشتیبانی
- `https://panel.example.com/s/...` برای هر سالن

دامنه این راهنما `example.com` است و پنل روی زیردامنه `panel.example.com` نصب می‌شود؛ دامنه خودتان را جایگزین کنید. زمان تقریبی کار: یک تا دو ساعت.

چرا این ترکیب: پنل هیچ بسته جانبی ندارد و فقط به Node.js نیاز دارد. Node.js، Nginx و Certbot همه از مخزن خود Ubuntu نصب می‌شوند، پس مشکل تحریم یا دسترسی به سایت‌های خارجی پیش نمی‌آید.

---

## ۱. خرید سرور

از یک ارائه‌دهنده ایرانی سرور مجازی بخرید. این مشخصات کافی است:

| مورد | مقدار |
| --- | --- |
| سیستم‌عامل | **Ubuntu 24.04** (مهم: نسخه ۲۲.۰۴ Node.js قدیمی دارد) |
| پردازنده و حافظه | ۱ هسته، ۱ تا ۲ گیگابایت رم |
| فضا | ۲۰ گیگابایت |
| IP | یک IP عمومی |

بعد از خرید، این سه چیز را از پنل ارائه‌دهنده یادداشت کنید: **IP سرور**، نام کاربری (معمولاً `root` یا `ubuntu`)، و رمز یا کلید SSH.

## ۲. دامنه و DNS

1. **دامنه:** اگر دامنه ندارید، یک دامنه `.ir` از [ایرنیک](https://www.nic.ir) یا یکی از نمایندگی‌هایش بخرید. ثبت دامنه `.ir` احراز هویت با کد ملی می‌خواهد.
2. **رکورد DNS:** در پنل DNS دامنه یک رکورد **A** بسازید:
   - نام: `panel`
   - مقدار: IP سرور
3. **صبر:** ۱۰ دقیقه تا چند ساعت صبر کنید. بعد در PowerShell کامپیوتر خودتان اجرا کنید:
   ```
   nslookup panel.example.com
   ```
   اگر IP سرور را نشان داد، DNS آماده است.

## ۳. ورود به سرور و آماده‌سازی

از PowerShell ویندوز (آدرس IP را عوض کنید):

```
ssh root@IP_SERVER
```

روی سرور، این دستورها را به ترتیب اجرا کنید.

**به‌روزرسانی سیستم:**
```
apt update && apt upgrade -y
```

**ساختن کاربر جدا برای برنامه** (برنامه با کاربر root اجرا نشود):
```
adduser --system --group --home /opt/ai-salon-assistant-platform salon
```

**دیوار آتش:** فقط SSH، HTTP و HTTPS باز باشد. پورت ۸۰۹۰ برنامه از بیرون بسته می‌ماند.
```
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw enable
```

## ۴. نصب Node.js، Nginx و Certbot

```
apt install -y nodejs nginx certbot python3-certbot-nginx
node --version
```

عدد نسخه Node باید ۱۸ یا بالاتر باشد. Ubuntu 24.04 نسخه ۱۸ دارد، که کافی است.

## ۵. کپی فایل‌های پنل روی سرور

از PowerShell کامپیوتر خودتان، در پوشه‌ای که `ai-salon-assistant-platform` داخلش است:

```
scp -r ai-salon-assistant-platform root@IP_SERVER:/opt/
```

روی سرور، مالکیت پوشه را به کاربر برنامه بدهید:
```
chown -R salon:salon /opt/ai-salon-assistant-platform
```

## ۶. فایل تنظیمات `.env`

روی سرور، یک رمز قوی بسازید و یادداشتش کنید:
```
openssl rand -base64 24
```

فایل تنظیمات را بسازید:
```
nano /opt/ai-salon-assistant-platform/.env
```

و این را بنویسید (رمز و شماره خودتان را بگذارید). فهرست کامل متغیرها با توضیح در `.env.example` هست:
```
ADMIN_PASSWORD=رمزی_که_ساختید
CONTACT=0912-000-0000
TRIAL_HOURS=12
PORT=8090
```

اگر می‌خواهید صفحه معرفی عمومی باز باشد و اطلاعات تماس پنل را نشان دهد، این‌ها را هم اضافه کنید:
```
SITE_OPEN=1
SITE_PHONE=شماره_تماس
SITE_PHONE_DISPLAY=نمایش_شماره
SITE_INSTAGRAM=نام_کاربری_پیج
```

ذخیره کنید (`Ctrl+O`، Enter، `Ctrl+X`) و دسترسی فایل را محدود کنید:
```
chown salon:salon /opt/ai-salon-assistant-platform/.env
chmod 600 /opt/ai-salon-assistant-platform/.env
```

## ۷. اجرای خودکار برنامه (systemd)

این کار باعث می‌شود برنامه با روشن شدن سرور خودش اجرا شود و اگر از کار افتاد، دوباره راه بیفتد.

```
nano /etc/systemd/system/ai-salon-assistant.service
```

```
[Unit]
Description=AI salon assistant platform
After=network.target

[Service]
User=salon
Group=salon
WorkingDirectory=/opt/ai-salon-assistant-platform
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```
systemctl daemon-reload
systemctl enable --now ai-salon-assistant
systemctl status ai-salon-assistant
```

باید `active (running)` ببینید. یک تست سریع از روی خود سرور:
```
curl http://127.0.0.1:8090/
```

## ۸. Nginx: وصل کردن دامنه به برنامه

```
nano /etc/nginx/sites-available/ai-salon-assistant
```

```
server {
    listen 80;
    server_name panel.example.com;

    client_max_body_size 300m;
    client_body_timeout 300s;
    proxy_request_buffering off;
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;

    location / {
        proxy_pass http://127.0.0.1:8090;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```
ln -s /etc/nginx/sites-available/ai-salon-assistant /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx
```

حالا `http://panel.example.com` باید در مرورگر باز شود، هنوز بدون HTTPS.

## ۹. HTTPS با گواهی رایگان

```
certbot --nginx -d panel.example.com
```

ایمیل را وارد کنید، شرایط را بپذیرید و گزینه هدایت خودکار به HTTPS را انتخاب کنید. Certbot گواهی را خودش هر چند ماه تمدید می‌کند. برای اطمینان از کار کردن تمدید:
```
certbot renew --dry-run
```

**اگر Certbot خطا داد:** گواهی رایگان از Let's Encrypt صادر می‌شود و دسترسی آن از ایران در بعضی شبکه‌ها محدود است. دو راه دارید:
- **CDN ایرانی:** دامنه را پشت CDN یک ارائه‌دهنده ایرانی ببرید و گواهی رایگان همان CDN را فعال کنید. در این حالت Nginx روی سرور می‌تواند روی پورت ۸۰ بماند.
- **گواهی پولی:** از یک فروشنده ایرانی گواهی بخرید و طبق راهنمای خودش در Nginx نصب کنید.

## ۱۰. تست نهایی

1. `https://panel.example.com/admin` را باز کنید. هر نام کاربری با رمز `ADMIN_PASSWORD` شما را وارد می‌کند.
2. یک سالن آزمایشی بسازید و لینکش را روی گوشی باز کنید.
3. در پنل سالن یک خط در دفترچه بنویسید و ذخیره کنید. در صفحه مدیریت «کپی برای AI» را بزنید و ببینید آن خط آمده است.
4. سالن آزمایشی را نگه دارید. می‌شود در جلسه فروش آن را به‌عنوان نمونه نشان داد.

## ۱۱. پشتیبان‌گیری از داده‌ها

همه داده‌ها در `/opt/ai-salon-assistant-platform/data.json` است. اگر این فایل از دست برود، دفترچه‌ها و نتایج همه سالن‌ها از دست رفته‌اند.

**پشتیبان خودکار روزانه روی سرور** (۳۰ روز آخر نگه داشته می‌شود):
```
mkdir -p /var/backups/salon
crontab -e
```
این خط را به آخر فایل اضافه کنید:
```
0 3 * * * cp /opt/ai-salon-assistant-platform/data.json /var/backups/salon/data-$(date +\%F).json && find /var/backups/salon -name 'data-*.json' -mtime +30 -delete
```

**هفته‌ای یک بار روی کامپیوتر خودتان** هم یک نسخه بگیرید، چون سرور ممکن است کلاً از دست برود. از PowerShell:
```
scp root@IP_SERVER:/opt/ai-salon-assistant-platform/data.json .\salon-backup.json
```

## ۱۲. به‌روزرسانی پنل

وقتی نسخه جدید فایل‌ها را داشتید، از PowerShell کامپیوتر خودتان:
```
scp ai-salon-assistant-platform/server.js root@IP_SERVER:/opt/ai-salon-assistant-platform/
scp -r ai-salon-assistant-platform/src ai-salon-assistant-platform/public ai-salon-assistant-platform/package.json root@IP_SERVER:/opt/ai-salon-assistant-platform/
```

روی سرور:
```
chown -R salon:salon /opt/ai-salon-assistant-platform
systemctl restart ai-salon-assistant
```

فایل‌های `.env` و `data.json` را هرگز از کامپیوتر خودتان روی سرور کپی نکنید، چون داده‌های واقعی را پاک می‌کند.

## رفع اشکال

| مشکل | بررسی |
| --- | --- |
| سایت باز نمی‌شود | `systemctl status ai-salon-assistant` و `systemctl status nginx` |
| خطای 502 | برنامه اجرا نیست: `journalctl -u ai-salon-assistant -n 50` |
| برنامه بالا نمی‌آید و می‌گوید `Missing ADMIN_PASSWORD` | فایل `.env` در مسیر `/opt/ai-salon-assistant-platform` نیست یا خالی است |
| دامنه به سرور نمی‌رسد | `nslookup panel.example.com` باید IP سرور را بدهد |
| فونت درست نمایش داده نمی‌شود | فونت Vazirmatn از خود برنامه سرو می‌شود (`/fonts/...`)؛ اگر فایل‌ها ناقص کپی شده‌اند، پوشه `public/fonts` را دوباره کپی کنید |

## امنیت، خلاصه

- رمز صفحه مدیریت قوی باشد و فقط تیم پشتیبانی آن را بداند.
- صفحه مدیریت فقط با HTTPS باز شود.
- لینک هر سالن فقط برای همان سالن‌دار فرستاده شود. خود لینک کلید ورود است.
- از `data.json` منظم پشتیبان بگیرید.
- سرور را ماهی یک بار به‌روز کنید: `apt update && apt upgrade -y`
