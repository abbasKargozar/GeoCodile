# مقایسه نمودارهای Spider با GCDkit 6.3.0

دو نمونه مصنوعی با مقدار ۱۰ و ۲۰ برای هر ستون، واحد ppm برای عناصر و wt% برای اکسیدها، با تابع واقعی `spider(..., plot=FALSE)` در GCDkit و تابع `SpiderPlot.prepare` مقایسه شدند. هر عنصر مشترک مستقلاً بر اساس نام آن تطبیق داده شده است؛ تعداد اختلاف‌ها بر اساس آستانه نسبی ۱e-۸ محاسبه شده است. این آزمون ترتیب محورها، ظاهر و خروجی ترسیمی را تأیید نمی‌کند.

آزمون سفارشی مقادیر مرجع GeoCodile را به GCDkit می‌دهد و فقط محاسبات را مقایسه می‌کند؛ بنابراین صحت مستقل مقادیر مرجع را اثبات نمی‌کند. نتیجه به شکل تعداد عناصر / تعداد اختلاف آمده است.

| نمودار GeoCodile | مرجع داخلی GCDkit | عناصر مشترک | اختلاف داخلی | آزمون سفارشی |
|---|---|---:|---:|---:|
| Dynamic & Custom Normalization | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 14 / 0 |
| Chondrite REE (Sun & McDonough 1989) - Standard Reference | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 14 / 0 |
| CI Carbonaceous Chondrite REE (McDonough & Sun 1995) | REE chondrite (McDonough & Sun 1995) | 14 | 0 | 14 / 0 |
| Chondrite REE (Boynton 1984) | REE chondrite (Boynton 1984) | 14 | 0 | 14 / 0 |
| Chondrite REE (Nakamura 1974) | REE chondrite (Nakamura 1974) | 10 | 2 | 10 / 0 |
| CI Chondrite REE (Evensen et al. 1978) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 14 / 0 |
| Chondrite REE (Taylor & McLennan 1985) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 14 / 0 |
| Solar System / CI Chondrite REE (Anders & Grevesse 1989) | REE chondrite (Anders & Grevesse 1989) | 14 | 0 | 14 / 0 |
| CI Chondrite REE (Palme & O'Neill 2014) | REE chondrite (Palme & O'Neill 2014) | 14 | 0 | 14 / 0 |
| Primitive Mantle Multi-Element (Sun & McDonough 1989) | Primitive Mantle Long (Sun & McDonough 1989) | 30 | 0 | 36 / 0 |
| Primitive Mantle / Pyrolite (McDonough & Sun 1995) | Primitive mantle (McDonough & Sun 1995) | 22 | 3 | 36 / 0 |
| Primitive Mantle (Palme & O'Neill 2014) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| Depleted MORB Mantle - DMM (Salters & Stracke 2004) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| Depleted MORB Mantle - DMM (Workman & Hart 2005) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 26 / 0 |
| N-MORB Normal Mid-Ocean Ridge Basalt (Sun & McDonough 1989) | NMORB Long (Sun & McDonough 1989) | 30 | 0 | 36 / 0 |
| E-MORB Enriched Mid-Ocean Ridge Basalt (Sun & McDonough 1989) | EMORB (Sun & McDonough 1989) | 22 | 0 | 36 / 0 |
| OIB Ocean Island Basalt (Sun & McDonough 1989) | OIB (Sun & McDonough 1989) | 22 | 0 | 36 / 0 |
| MORB Subduction Zone Multi-Element (Pearce 1983) | MORB (Pearce 1983) | 12 | 0 | 15 / 0 |
| Ocean Ridge Granite - ORG for Granitoids (Pearce et al. 1984) | ORG (Pearce et al. 1984) | 12 | 0 | 12 / 0 |
| Chondrite Multi-Element Extended (Thompson 1982) | Chondrites (Thompson 1982) | 19 | 0 | 19 / 0 |
| Upper Continental Crust - UCC (Rudnick & Gao 2003) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| Upper Continental Crust - UCC (Rudnick & Gao 2014) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| Middle Continental Crust - MCC (Rudnick & Gao 2003) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| Lower Continental Crust - LCC (Rudnick & Gao 2003) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| Bulk Continental Crust - BCC (Rudnick & Gao 2003) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| Upper Continental Crust (Taylor & McLennan 1995; adapted from 1985) | Upper Continental Crust (Taylor & McLennan 1995) | 21 | 0 | 35 / 0 |
| Lower Continental Crust (Taylor & McLennan 1995; adapted from 1985) | Lower Continental Crust (Taylor & McLennan 1995) | 20 | 0 | 34 / 0 |
| Bulk Continental Crust (Taylor & McLennan 1995; adapted from 1985) | Bulk Continental Crust (Taylor & McLennan 1995) | 20 | 0 | 34 / 0 |
| Continental Crust Reference (Wedepohl 1995) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 36 / 0 |
| PAAS - Post-Archean Australian Shale (Taylor & McLennan 1985) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 33 / 0 |
| PAAS Revised High-Precision REE+Y (Pourmand et al. 2012) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 15 / 0 |
| NASC - North American Shale Composite (Gromet et al. 1984) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 26 / 0 |
| ES - European Shale Composite (Haskin & Haskin 1966) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 15 / 0 |
| UCC for Sedimentary Geochemistry (McLennan 2001) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 42 / 0 |
| Modern Seawater REE+Y Normalization for Carbonates/BIFs (Alibo & Nozaki 1999) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 15 / 0 |
| Chondrite-Normalized Ni-PGE-Au-Cu Pattern (Naldrett & Duke 1980) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 9 / 0 |
| Mantle-Normalized Ni-PGE-Au-Cu Pattern (Barnes et al. 1988) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 9 / 0 |
| CI Chondrite PGE Normalization (McDonough & Sun 1995) | معادل داخلی شناسایی نشد | — | قابل مقایسه مستقیم نیست | 9 / 0 |

## موارد اختلاف مرجع داخلی

| نمودار | عنصر | مرجع GeoCodile | مرجع GCDkit |
|---|---|---:|---:|
| spider:ree-nakamura-1974 | La | 0.329 | 0.33 |
| spider:ree-nakamura-1974 | Lu | 0.0339 | 0.034 |
| spider:pyrolite-mcdonough-sun-1995 | Th | 0.0795 | 0.08 |
| spider:pyrolite-mcdonough-sun-1995 | U | 0.0203 | 0.02 |
| spider:pyrolite-mcdonough-sun-1995 | Lu | 0.0675 | 0.068 |

مقادیر خام GCDkit در `gcdkit.tsv` و اختلاف‌های عنصر به عنصر در `details.tsv` ثبت شده‌اند. نبود معادل در جدول به معنی نبود روش مشابه یا خطای GeoCodile نیست. تفاوت دو استاندارد همنام نیز لزوماً خطای یکی از برنامه‌ها نیست و به بررسی منبع اصلی نیاز دارد.

آزمون از نمونه‌های مثبت و کامل استفاده می‌کند. داده مفقود، صفر، مقادیر منفی، واحدهای ترکیبی، محاسبه مستقل میانگین پویا، ترتیب عناصر و رسم بصری در GCDkit در این مقایسه بررسی نشده‌اند. در آزمون سفارشی میانگین مرجع محاسبه‌شده توسط GeoCodile به GCDkit داده می‌شود؛ بنابراین خودِ محاسبه میانگین به صورت مستقل آزمون نشده است.
