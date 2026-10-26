# נקודת המשך — ניסוי Skyscanner דרך Omkar Cloud עבר — 26.10.2026

- החיבור הרשמי Skyscanner הותקן ב־ChatGPT והחזיר בחיפוש חי 10 מסלולים. זה אינו מפתח לאתר ואינו משולב בייצור; בכלי הזמין אין שדות לנוסעים/כבודה/ישיר.
- Bright Data: הבונה האוטומטי נכשל פעמיים; קיימת טיוטה c_mvo3v4gvtlbxcjkg5, draft mvo44r45mxhsl90yi. UI/API מהסביבה החזירו Site Unavailable לפני התחברות. אין עוד צורך במפתח Bright או איפוס הרשאות. המשתמש אינו רוצה לפנות לתמיכה או לערוך קוד בטלפון. אין לטעון שהסקייסקנר מחובר לייצור.
- מסלול חדש שנבדק בפועל: Omkar Cloud Skyscanner Scraper, ספק צד שלישי ולא API רשמי של סקייסקנר. GET https://skyscanner-scraper.omkar.cloud/flights/search-roundtrip, header API-Key. דף הניסיון: https://www.omkar.cloud/tools/skyscanner-scraper/search-round-trip-flights . API קבוע מתועד; אין צורך בסורק מותאם ב־Bright.
- דף הניסיון דרש CAPTCHA. הועבר למשתמש באמצעות requestUserTakeover('captcha'), המשתמש הודיע בוצע, ואז לחצנו Get Live Data. התקבלה HTTP 200, status complete, 18 תוצאות בסך הכל; הוחזרו 3 הראשונות לפי cheapest. זמן הריצה המוצג 16137ms. לא נעקפה הגנת גישה ולא נוצר חשבון.
- בדיקת echo: TLV–MXP, depart_date 2026-10-28, return_date 2026-11-01, adults 2, children/infants 0, economy, USD, market IL, stops 0. הזולה: יציאה 10:50–14:15, חזור 05:00–09:55, Wizz Air Malta, 14 אפשרויות מוכרים. Bravofly $533.98; Gotogate $539.99; Getaways.co.il $545.98; Wizz Air $573.53 (is_airline true); Kiwi.com $574; Trip.com $597. קישורי המוכר משתמשים ב־HTTPS skyscanner.net transport_deeplink וכוללים passengers=2 ו־ticket_price תואם לסכום. פלט תמציתי ללא קישורי session נמצא ב־docs/pilots/2026-10-26-omkar-skyscanner.json.
- אין כבודה/טרולי בפלט ולכן אסור לסמן כטרולי כלול או לדירוג כשנדרש טרולי. מחיר בקופה סופית לא נבדק. API מחזיר קוד שיווק I* ומספרים I*6406/I*6405 עבור Wizz Air Malta, לעומת W4 אצל מקורות קודמים; לא למזג לפי שינוי שרירותי בלי מיפוי מאומת.
- לפי תיעוד הספק ב־https://github.com/omkarcloud/skyscanner-scraper, Basic: 1,000 calls/month, no credit card. טרם אומתו חשבון, מפתח ומכסה בפועל; אין להציג זאת כ־1000 חיפושי טיסות מלאים או להפעיל רקע רחב/סריקה שנתית לפני הגבלת מכסה.
- המשך נחוץ: חשבון Omkar אישי במסלול חינמי ומפתח API ממנו; זה מפתח אחר מ־Bright ומ־SerpApi. כניסה/יצירת חשבון רק בזרימת browserAuth, עצירה לפני קבלת חוזה/תנאים אם נדרשת. לאחר קבלת מפתח, לשמור כ־OMKAR_API_KEY סוד Functions/production, לבדוק API ישיר, לבנות מתאם צד שרת עם quota/cache SQL, echo/שתי רגליים/נוסעים/מחיר כולל/קישור/כבודה, בדיקות ו־QA, ורק אז לחבר לייצור. עד אז גרסת האתר 4.8 ללא שינוי.
- Google/SerpApi כבר מחזיר אפשרויות מוכרים וחברות תעופה ישירות; זה מקור Google ולא בדיקה עצמאית באתר חברת התעופה. אין לטעון לכיסוי כל השוק.

---

# נקודת המשך — ניסוי Bright Data לסקייסקנר — 25.10.2026

- המשתמש פתח חשבון Bright Data, הציג 5,000 קרדיטים חינמיים והעביר מפתח במפורש כדי שנחבר בעצמנו. המפתח נשמר דרך חיבור Netlify כ־BRIGHTDATA_API_KEY, סוד, Functions, production. אין לרשום את ערכו בקוד או בתיעוד ואין לבקש אותו שוב.
- ניסיון read-only ב־GET https://api.brightdata.com/dca/collectors_list עם Authorization Bearer החזיר HTTP 200 אך גוף HTML שכותרתו Site Unavailable, ללא JSON. הדבר אינו מאמת ואינו שולל את תקינות המפתח. אין לטעון שהמפתח שגוי, שהאימות הצליח או שהשירות מחזיר מחירי סקייסקנר. לא ניסינו לעקוף את חסימת הגישה.
- בקטלוג הציבורי הרשמי docs.brightdata.com/scrapers.json לא נמצאה התאמה ל־skyscanner. דף השיווק מציע בניית סורק מותאם ב־Scraper Studio, ולא הוכחה תבנית מוכנה שמחזירה את מחירי המוכרים.
- לא נוצר סורק, לא הופעל איסוף מחירים ולא שונה קוד הייצור. לא נוסף מקור Skyscanner לתוצאות. גרסת האתר הפעילה נשארה 4.8.0 המתועדת בהמשך.
- הניסוי הנדרש: TLV–MXP, W46406 ב־28.10.2026 10:50–14:15, W46405 ב־1.11.2026 05:00–09:55; 2 מבוגרים, תיירים, ישיר. להחזיר מוכר, סכום USD כולל לשני הנוסעים והלוך/חזור, בסיס מחיר מאומת, כבודה כפי שדווחה, כתובת הצעה וזמן הבדיקה. Getaways ייכלל רק אם חזר בפועל; אין להניח שמחיר $549 מהצילום עדיין זמין.
- המשך אפשרי מתוך חשבון המשתמש: Scrapers > Scraper Studio, יצירת ניסוי חד־פעמי במסגרת הקרדיטים החינמיים בלבד. נדרשים Collector ID ופלט אמיתי כדי לאמת תוצאות לפני כל חיבור לאתר. אין שדרוג מסלול, הפקדה, הוספת כרטיס או ריצות חוזרות.
- מקורות רשמיים: https://docs.brightdata.com/api-reference/scraper-studio-api/list-scrapers ; https://docs.brightdata.com/products/scraper-studio/build-with-the-cli ; https://docs.brightdata.com/general/account/billing-and-pricing/free-tier ; https://docs.brightdata.com/scrapers.json .
- אזהרת המשך טכנית: עותק scratch שנבדק בתור הזה הכיל HANDOFF של 4.5 למרות ש־main כבר 4.8. יש לרענן את כל המקורות מ־main לפני עריכת קוד. מסמך זה נכתב על בסיס הגרסה העדכנית מ־GitHub, ללא דריסה של התיעוד הקודם.

---

# מצב עדכני — 4.8.0 — 25.10.2026

פורסם ב־25.10.2026 בשעה 18:00 בישראל: קומיט eb77386717a739a37c37e7b1162eada644444800; פריסה 6ade278d4153b3c06e3d3211, ready ללא שגיאה. 114 בדיקות עברו ו־QA דפדפן בדק לחיצה על ההשוואה הממוקדת, שינוי מחיר/דירוג ושימור צמדים אחרים. בדיקות ייצור ללא session: דף כניסה 200 בלי טופס פרטי, API ההשוואה 401, HTML פרטי 404. אין מיגרציה.

- הבעלים הציג סקייסקנר Getaways במחיר $549 לשני נוסעים מול Kiwi $598 אצלנו; אותם W46406/W46405, 28.10–1.11, TLV–MXP. אין לבלבל $275 לאדם בסקייסקנר עם המחיר לשניים. תנאי Getaways/עמלות/כבודה לא אומתו מהצילום.
- בוצעה פנייה אחת חיה נוספת ל־SerpApi עם selected_flights_json ו־deep_search=true לאותם מספרי טיסות. נורמלו 10 הצעות; בזמן הבדיקה Flightnetwork $578, Kiwi $612, Wizz $619; Getaways לא התקבל. אין השוואה כאילו $549 עדיין זמין עכשיו. הסיבה המדויקת לחוסר Getaways לא הוכחה; מקור גוגל אינו כולל את כל מוכרי סקייסקנר.
- נוסף ״בדיקת מוכרים נוספת״ בכרטיסים ישירים עם מספרים וזמני שתי הטיסות. API בעלים/CSRF ותוכנית חיפוש מאומתת, קלט בחירה מוגבל ולא מאפשר יעד/תאריכים אחרים. גלישה ממוקדת בגוגל ולא החלשת תנאי כבודה. פנייה אחת בכפוף למכסה ולמטמון הקיימים, timeout 35 שניות במקום 18 רק לבקשה המעמיקה.
- עדכון Google לאותו צמד שומר את ההצעות של צמדים אחרים, מאחד לפי מספרי טיסות/שדות/זמנים וממיין מחדש. sourceFilter חוזר לכולם. נורמלו מספרי טיסות עם/בלי רווחים, וזמנים עם שניות/אזור זמן. זמנים/מחלקה/נוסעים/מסלול שנבדלים מהבחירה נפסלים.
- checkedAt נלקח מ־observedAt של כל הצעת גוגל כשהוא קיים, כדי שמיזוג בדיקה חדשה לא יאריך את חיי ההצעות הישנות.
- אין מיגרציה/סודות חדשים/מסלול בתשלום. אין סקייסקנר אוטומטי ואין הבטחת המחיר הנמוך בכל מקום. המעקב ברקע עדיין Kiwi.
- בדיקות חדשות: בחירת טיסה ממוקדת, קודי עיר/שדה, פנייה יחידה, אימות בעלים/CSRF/תוכנית/תקציב/FX, ואי־חידוש תוקף הצעה ישנה במיזוג.

--- היסטוריית מסירה ---

# מצב עדכני — 4.7.0 — 25.10.2026

פורסם בהצלחה ב־25.10.2026 בשעה 17:24 בישראל. קומיט 7bd55767c93d872f2fcd2fdcaec575483115fac1; פריסה 6ade1f031d15075d20056266, ready וללא שגיאה. Netlify אישרה מיגרציה 20261025150000_google_flights applied בענף production. 111 בדיקות ו־QA דפדפן עברו. בדיקות ייצור: דף כניסה בלבד ללא session, API חיפוש/היסטוריה/קישור Google החזירו 401, HTML פרטי 404; configured ו־paired נשארו true. בדיקת Google POST אישרה meta-refresh ב־HTTPS ל־www.israir.co.il; בקשת GET ליעד לא השלימה אימות טעינת דף, ולא נעשה ניסיון לעקוף חסימה. אין טענה שהמחיר נבדק בקופה או שנעשתה רכישה.

- Google Flights/SerpApi חובר לחיפוש החי, כולל פענוח הלוך→חזור→אפשרויות מוכרים. בודק עד 3 אפשרויות הלוך ועד 3 צמדי טיסות, ללא טענה לכיסוי כל גוגל. רק הצעות מוכר מלאות עם קישור ותנאים מתאימים נכנסות לדירוג.
- SERPAPI_API_KEY הוגדר דרך חיבור Netlify כסוד, Functions/production. בדיקת חשבון: Active ומכסה פנויה. אין לשמור או להציג את ערך המפתח. הבעלים אישר חיבור והעביר מפתח; אין צורך בחשבון או אישור נוסף.
- בדיקת אמת במתאם החדש: TLV–BER 5–8.11.2026, 2 מבוגרים, ישיר וטרולי; 7 פניות, 22 הצעות עם קישור ואימות כבודה, כולל ישראייר ואל על ישירות ומוכרים כמו SkyGini, Alice, Trip.com ואחרים. מחירים זמניים אינם נתון קבוע/דוגמה לייצור. אין הכפלת סכומים; price מתייחס להרכב שנשלח ואומת ב־search_parameters.
- מכסת שימוש שמרנית במסד: 230/32 ימים ו־45/שעה לכל fingerprint של מפתח; נעילה בעת שמירת פנייה. מטמון מקומי 5 דקות. no_cache=true אצל הספק. פניות בדיקה ראשוניות מחוץ למונה; מרווח 20 הבקשות נבחר לשם כך. אין תשלום, שדרוג או שימוש בגוגל במעקבי רקע.
- טבלת השוואת מוכרים סגורה לכל טיסה ומספר מוכרים גוגל בשורה גלויה. מיון לפי מחיר כולל ומטבע אחיד. אין שינוי בדרישות טרולי כדי להגדיל תוצאות. פרטי כבודה חסרים משאירים הצעה מחוץ לדירוג.
- checkout נשמר צד שרת, קשור לבעלים, תוקף 10 דקות; GET מאומת מגיש עמוד מעבר עם POST ל־Google בכתובת הקבועה בלבד. CSP מאפשר HTTPS בהמשך כדי ש־Google תוכל להפנות לאתר המוכר. אין קנייה אוטומטית. בדיקת Google handoff קיבלה 200 ו־meta-refresh, בלי CAPTCHA; לא הוזנו פרטים או תשלום.
- מיגרציה חדשה: 20261025150000_google_flights.sql; אין לשנות מיגרציות קודמות. סכימה נוספת בלבד.
- בדיקות: מתאם וסכמת תוצאות, כבודה/תאריכים/נוסעים/מטבע, מניעת קישור לא מורשה, מכסה ומטמון ב־SQL, קישור פרטי/בעלות/תוקף/escaping, זרימת חיפוש ו־FX/תקציב. QA דפדפן 360/390/768/1440 על תגובות אמת שמורות ומסד מקומי עבר, כולל מוכרים ישירים, היסטוריה ומטבע. אין גישה באמצעות סיסמת הבעלים בייצור.

--- היסטוריית מסירה ---

# מצב עדכני — 4.6.0 — 25.10.2026

פורסם בהצלחה ב־25.10.2026, 16:24 שעון ישראל. קומיט b02a12888a8499116dabe9c636511f3dd5d2ad34; פריסה 6ade1118dde296c4f7c1b866, ready וללא שגיאה. Netlify אישרה שהמיגרציה החדשה applied בענף production. 103 בדיקות עברו; QA דפדפן עם השרת והמסד האמיתיים וספקי דמה עבר ב־360/390/768/1440 פיקסלים. בדיקות ייצור ללא session: דף כניסה 200 ללא טופס פרטי, API חיפוש/היסטוריה 401, HTML פרטי 404. configured ו־paired נשארו true. התוכן הפרטי והתוצאות נבדקו מקומית; לא בוצעה כניסה עם סיסמת המשתמש בייצור.

- תצוגה ראשית: עד 3 טיסות שונות לתאריכים המדויקים לפי מחיר כולל עולה; כפילויות מוכרים מאוחדות לצורך השלישייה בלבד. כל השעות וההצעות שהתקבלו נשארות ברשימה סגורה.
- שעות יציאה ונחיתה בשני הכיוונים, מחיר לכל הנוסעים, טרולי וקישור רכישה בכל כרטיס. ILS ברירת מחדל; מטבע וכיסוי בפאנל סגור.
- גמישות יום: `flexMode:independent` בודק עד 9 צירופי הלוך/חזור. legacy shift ו־±3 נשמרו. תקרה 12 צירופים ללא דגימה. חלופות נפרדות והפרש מול המקור רק כשיש הצעה מתאימה. שמירת התראה מחיפוש independent עוקבת אחר התאריכים המקוריים בלבד, ומסבירה זאת לפני השמירה.
- היסטוריית חיפושים חדשה: עד 50 רשומות לכל בעלים, קריטריונים ומחירים היסטוריים, מילוי חוזר, הפרדת בעלים ואימות/CSRF. מחירים וקישורי הזמנה אינם נשמרים כתוצאות חיות. חיפושים ישנים שלא נשמרו אינם ניתנים לשחזור. מיגרציה חדשה additive: 20261025100000_search_history.sql; אין לערוך מיגרציות קודמות.
- בדיקות נוספו לתשעת הצירופים, מניעת כפילויות, הפרדת תאריכים, שמירת היסטוריה ב־SQL/בעלות/תקרה/CSRF. שעון מסד הבדיקות הקיים הוקפא לתאריך fixture כדי שלא ייכשל אחרי שעת הבדיקה הקבועה; אין שינוי במנוע מעקב הייצור.
- Google/SerpApi/Skyscanner לא חוברו. אין מפתחות חדשים או הוצאה כספית. בדיקת Google הישירה נחסמה ב־CAPTCHA ולא נעקפה. SerpApi דורש מפתח חשבון משתמש; סקייסקנר API מוגבל לשותפים מאושרים. אין הבטחת מחיר נמוך מכל השוק.

--- היסטוריית מסירה ---

# מצב עדכני — 4.5.0 — 25.10.2026

4.5 פורסמה בהצלחה: קומיט c2614b213ea2989dc1db7ce7018ccbe5f05bbfac, פריסה 6addc19cfd7cc1d6ad952d2c, ready ללא שגיאה. בדיקות ייצור: דף כניסה בלבד ללא session, חיפוש/עדכון ללא זיהוי 401, HTML פרטי 404; configured ו־paired נשארו true.

- נוספו טרולי כברירת מחדל בטופס, גמישות 0/±1/±3 ימים סביב חופשה קבועה, השוואה למחיר בתאריך המקורי כשקיים, בורר מועד ושורת מינימום לכל צירוף.
- נוספה השוואת מקור עצמאי Skiplagged: רגיל בלבד, מבוגרים בתיירים וללא דרישת כבודה; אין hidden-city או כרטיסי קונקשן נפרדים. הבדיקה מול הסכמה הרשמית והחיה הצליחה, וגם שתי פניות אמת ל־TLV–BER 5–8.11: ל־2 מבוגרים מחיר 858$, ולאחד 429$ לאותה בחירת טיסות; אין הכפלה בקוד. מחיר עתידי אינו מובטח.
- Kiwi עם טרולי נבדק בפועל ל־TLV–BER 26–29.10 לשני מבוגרים, החזיר 4 הצעות; הזולה בזמן הבדיקה 574$ עם 2 טרולי להרכב וקישור ספק. אלו תוצאות בדיקה זמניות, לא תעריף קבוע.
- עדכון מחיר ידני פונה רק למקור שנבחר לאותו צירוף מתוכנית החיפוש המאומתת. שומר אימות פרטי/CSRF/מקור, תקרת בקשות ותקציב. אינו קונה.
- שימור טווח וטרולי בהמרת חיפוש גמיש למעקב. מעקבים קיימים והיסטוריה אינם משוכתבים. מקור המעקבים עדיין Kiwi והיסטוריה מסוננת לפי מקור.
- נשמרו שורות דקות, מטבע אחיד, צבעי פערים והפרדת תצפיות בלי קישור/בסיס מחיר מהדירוג הראשי.
- אין מיגרציה חדשה, סודות חדשים, חשבון ספק או שירות בתשלום.
- 97 בדיקות אוטומטיות עברו. QA דפדפן עבר ב־360/390/768/1440: חיסכון בין תאריכים, סינון מועד, בדיקה חוזרת, מטבע, המרה למעקב ואימות פרטיות.

--- היסטוריית מסירה ---

# מצב עדכני — 4.4.0 — 25.10.2026

זהו עדכון עליון; הרשומות בהמשך מתארות היסטוריית פיתוח, כולל מצבים שכבר השתנו.

- GitHub מחובר ו־main מתפרסם אוטומטית לאתר הקיים. 4.4.0 פורסמה: קומיט daa819a19e4bd6fc17ed279728cbfd57b12b88ad, פריסה 6addbad3963963f81103456f, ready ללא שגיאה. כוללת Kiwi כמקור למחירים עם קישור להזמנת אותה הצעה. בדיקות ייצור: GET / דף כניסה בלבד, API live-search ללא זיהוי 401, HTML פרטי 404; בעלים מוגדר ו־Telegram מחובר. 89 בדיקות ובדיקת דפדפן עברו.
- בדירוג הראשי נדרש מחיר כולל, עדכני וקישור ספק מאושר. Soar ללא קישור ו־OctoTrip עם בסיס מחיר לא ברור אינם זוכים ואינם יוצרים פער או חיסכון.
- Kiwi נבדק בשאילתת אמת TLV–BER 26–29.10 לשני מבוגרים, 9 הצעות; קישור לדוגמה נבדק עד דף הזמנה תחת TLS רגיל ובו הרכב 2-0-0. לא בוצעה רכישה.
- מקור המעקבים הוחלף ל־Kiwi. היסטוריה מסוננת לפי source=Kiwi; מעבר מקור אינו ירידת מחיר. אחרי החלפת מקור התראת חריג מתחממת מחדש על 7 ימי תצפית. pending ישן בלי קישור Kiwi מסומן discarded, בלי סימון כשליחה ובלי משלוח.
- נשמרים הסיסמה, בעלות Telegram, המעקבים והתזמון. אין מיגרציה חדשה ואין שינוי במיגרציות שהוחלו.
- תוצאות דקות וצבעוניות; מטבע אחד ILS/USD לכל תוצאות החיפוש, שקל כברירת מחדל. לינק להזמנה נגיש בכל הצעה שנכללה בדירוג. מחיר והקצאת כבודה דורשים אימות בקופה.
- README נכתב מחדש לפי המצב העדכני; בו פרטי המקורות, המגבלות והפריסה. אין סודות בקוד.

---

# HANDOFF — הטיסות שלי, גרסה פרטית 4.0.1 — 24.10.2026

## עדכון פריסה — בוצע

- הושלמה התחברות רשמית ל־Netlify CLI באמצעות אישור המשתמש.
- האתר הקיים: tlv-flights-bot, מזהה 21dfadae-e6a8-4e8c-bc45-da7eff549d82.
- כתובת פעילה: https://tlv-flights-bot.netlify.app
- פריסת ייצור מוצלחת: 6add0fba8c10ccb2afe7deaf.
- יומן: https://app.netlify.com/projects/tlv-flights-bot/deploys/6add0fba8c10ccb2afe7deaf
- שתי המיגרציות סומנו applied בענף production.
- setup הושלם: ok:true, menuOk:true; ה־webhook הוא הכתובת הקבועה של האתר.
- GET / מציג דף כניסה בלבד. API אימות החזיר 200, configured:false, paired:false.
- API חיפושים ללא זיהוי החזיר 401; כתובת הקובץ הפנימי החזירה 404.
- לא נבחרה סיסמה ולא הוגדר בעלים: פעולות אלה נותרו למשתמש באתר.
- לא נשלחו הודעות טלגרם ולא בוצעה רכישת טיסה.
- הקוד לא נדחף ל־GitHub; ה־ZIP המעודכן הוא עותק המקור למסירה.

בתהליך נמצא שמשתני CONTEXT ו־URL אינם תמיד זמינים ב־process.env בזמן ריצה.
נוספה תלות @netlify/functions, ו־lib/env.js נעזר בהקשר הבקשה דרך getContext().
נבדק שהטיוטה דוחה את API ההגדרה ב־403, בעוד ייצור מאפשר גישה לדף ההגדרה.
נוספו שתי בדיקות: סך הכול 63 בדיקות עברו לפני פריסת הייצור.

## מה נמסר

אתר אישי לשימוש הבעלים בלבד. האתר הוא הממשק הראשי; Telegram מקבל התראות.
נשמרו החיפוש המקיף, תוכנית 365 הימים, ההיסטוריה והמעקבים מגרסה 3.0.

הגרסה נכתבה ונבדקה מקומית ובהמשך פורסמה, כמפורט בעדכון הפריסה לעיל.
ההיסטוריה הבאה מתארת את מסירת הקוד הראשונית; עדכון הפריסה הוא המצב העדכני.

## שלב ההפעלה שחסר

האתר ומסד הנתונים כבר הועלו. נשאר לבחור סיסמה ולחבר את חשבון הבעלים בטופס באתר.
הצעדים המלאים להעלאה חוזרת נשמרים להלן לצורכי המשך.
README כולל את השלבים המלאים. תקציר:

1. פריסת טיוטה, בדיקת Database והמיגרציות, ואז פריסת ייצור.
2. WEBHOOK_SECRET אקראי, 32 תווים לפחות; אם הוחלף, פריסה ורישום מחדש דרך setup.
3. באתר: הגדרה ראשונית עם אותו secret ובחירת סיסמת כניסה של 12 תווים לפחות.
4. שליחת פקודת /pair שהאתר מציג לבוט, מהטלגרם של הבעלים. קוד לעשר דקות ולחיבור אחד.
5. כניסה לאתר בסיסמה, יצירת חיפוש קטן ובדיקת קבלת התראה אמיתית לפני הרחבה לשנה.

אין לשלוח סודות בצ׳אט. אין ליצור חשבון או בוט חדש. Database עשוי לצרוך קרדיטים;
לא הופעל שירות בתשלום במסגרת הכנת הקוד.

## מבנה הפרטיות

- שני דפי HTML נמצאים ב־lib/pages, מחוץ לתיקיית public.
- הפונקציה private-site משרתת /, /app ו־/index.html; בלי session היא מחזירה דף כניסה בלבד.
- cookie חתום, HttpOnly, Secure, SameSite=Strict, 12 שעות; גרסת session במסד נתונים.
- סיסמה: scrypt, מלח אקראי, ללא סיסמה גלויה. אימות Origin ו־CSRF לפעולות cookie.
- הגדרה ואיפוס דורשים WEBHOOK_SECRET; התשובה אינה מחזירה אותו או את הסיסמה.
- הקוד החד־פעמי נשמר כ־SHA-256, עם תפוגה. ה־UPDATE מתנה owner_id IS NULL,
  ולכן שני חשבונות אינם יכולים לתפוס בעלות בו־זמנית, ואי אפשר להחליף בעלים בקוד נוסף.
- איפוס סיסמה ויציאה מבטלים כניסות קודמות; איפוס אינו משנה את חשבון Telegram המחובר.
- ה־webhook דוחה משתמש אחר וקבוצות לפני הפעלת אשף החיפוש.
- API חיפוש דורש owner דרך session או initData חתום ומוגבל לבעלים.
- תור הסריקה, בחירת מנויים ושליחת התראות מסוננים לבעלים גם בשכבת SQL.
- בלי בעלים מחובר אין סריקות או שליחה, גם אם קיימים מנויים מגרסה קודמת.
- אין הרשמה ציבורית. דף הכניסה עצמו נגיש; הוא אינו מכיל נתונים אישיים.
- אין להפעיל חסימת תעבורה לכל הפרויקט בלי להחריג webhook: הדבר עלול לחסום Telegram.

## מסד נתונים ומיגרציות

אין לערוך את המיגרציה הקודמת לאחר שהוחלה. נוסף קובץ חדש:
20261025001000_private_owner.sql — בעלים יחיד וגיבובי סיסמה/קוד, וניסיונות כניסה.
תיקיית lib/pages כלולה ב־included_files ב־netlify.toml.
חבילת @netlify/database נשארת external למניעת dynamic require ב־ESM.

## בדיקות שהושלמו

- 63 בדיקות אוטומטיות: החיפוש והמעקבים הקודמים, אימות סיסמה, חתימת cookie,
  תוקף וגרסת כניסה, CSRF/Origin, חסימת Telegram אחר, הגשת HTML מוגנת,
  הגבלת ניסיונות, זוגיות חד־פעמית, שימור בעלים באיפוס ופעילות סורק לבעלים בלבד.
- המיגרציות ותהליכי ה־SQL נבדקו בפועל ב־PGlite מקומי.
- בדיקת דפדפן מלאה עם HTTP handlers ומסד נתונים מקומי אמיתי:
  הגדרה ראשונית → קוד חיבור → אירוע Telegram מדומה ומשלוח אישור מדומה →
  כניסה בסיסמה → יצירת 365 משימות → חסימת דפדפן אחר → יציאה וביטול גישה.
- בבדיקת הדפדפן נאכפו בדיקות אבטחת Origin רגילות; לא נעשה שימוש ב־disable-web-security.
- נבדקו תצוגת 390 פיקסלים ו־1440 פיקסלים וללא גלילה אופקית בבדיקה.
- צילומי המסך שימשו לביקורת פנימית בלבד ואינם חלק מהמסירה.
- נבנו שבע פונקציות וכולן נטענו בהצלחה לאחר הבנייה. הפונקציה הבנויה
  קראה את שני דפי ה־HTML ובחרה נכון דף כניסה ללא cookie ודף יישום עם cookie תקף.
- בעת עדכון ריפו קיים יש למחוק את public/index.html הישן, ולא רק להוסיף קבצים.

## טרם נבדק

שמירת cookie במכשיר המשתמש,
Web App בתוך לקוחות Telegram שונים, חיבור בעלים אמיתי, משלוח הודעות אמיתי,
זמני מקור הטיסות בעבודה שנתית ועומס. אין להציג את הגרסה כפעילה לפני השלמתם.

## מגבלות מנוע החיפוש שנשארו

מקור Soar יחיד, דולר והמרה להמחשה. זיהוי חריגה דורש לפחות 7 ימי תצפית
לאותה בקשה בתוך 30 יום, סף אחוזים וגם חיסכון של 50$; אינו מחיר השוק כולו.
365 תאריכי יציאה הם תור מדורג, לא סריקה מיידית. ברירת המחדל שש קריאות בשעה;
61 שעות לפחות ל־365 משימות בתור פנוי, לפני שגיאות/חיפושים אחרים.
אין רכישה אוטומטית או הבטחת זמינות/התרעה על כל הזדמנות.


## City names update — 2026-10-24
Fixed מינכן, added German/Austrian/Philippine and other city names in Hebrew/English, spelling aliases and Unicode normalization. Search field suggestions come from the same server destination list; unknown-city errors identify the failed input. 63 tests and city alias checks passed.


## External comparison — 2026-10-25
Added route/date links for Google Flights, Skyscanner, KAYAK to API results and Telegram alerts. No external live-price API connected. Dashboard per-result manual USD total calculator requires matching-trip confirmation before showing amount/percentage difference from timestamped Soar observation. Manual values are not persisted or used for alerts. All 63 tests pass. Browser verification blocked by Chromium extraction permissions; no live deploy yet (CLI auth ticket pending).


## Free sources v4.1.0 — 2026-10-25
Connected public OctoTrip MCP (no key) with actual TLV–MUC sample verified, query echo validation, both-leg route/date/stop filtering, bounded timeouts and safe affiliate redirect URLs. Child ages 12+ map to adult category; exact child-age and baggage allocation still require seller verification. Provider price basis is unspecified: never multiply it, label it whole-party, compute automatic savings, or mix it into Soar history/alerts. Unsupported first/premium cabins and required checked-bag filters skip this source.
Connected Piratefly free REST for route-only historical context; cache 24h, at most 20 distinct route checks per rolling day in this private database. Attribute Piratefly CC BY 4.0. Never use this general route median as exact-date/group/direct/bag baseline.
New migration 20261025013000_free_sources creates task comparisons (cascade delete) and daily route context. Worker collects both independently before Soar; failures do not block primary scanning. Only owner-associated active tasks are selected by existing scanner. Source results are owner-protected and accessible even without a Soar quote. Telegram automatic alerts remain based on Soar only; Google/Skyscanner/KAYAK route links included.
68 automated tests pass including real PGlite migration, source isolation, daily limit, itinerary/headcount/currency/URL validation. Mobile390 and desktop1280 browser checks passed including manual comparison gate/delta and source labels.
SerpApi verified free tier250 searches/month but NOT connected: requires the owner's account/API key. Travelpayouts cached data requires owner signup/token; not connected. FlightPowers free OAuth source is limited and intended for personal interactive use, not shipped scan automation. No paid fallback.

Production published: deploy 6add1e9723a476f8d6d11b6f; ready, migration applied on production. Public auth status configured=true, paired=true, unauthenticated=false access; source repo on GitHub still not updated because GitHub access unavailable. Latest source archive contains this deployment.


## Immediate private search v4.2.0 — 2026-10-25
New owner-only POST live-search endpoint: plan validation then one streamed NDJSON request per itinerary, 2 browser requests in parallel. Soar and OctoTrip run concurrently with independent replies and bounded deadlines (35s/45s, overall50s). No saved watch, alerts or monitor queue in this path. Owner cookie or signed Telegram identity plus CSRF/Origin checks; production-only and Netlify24 requests/min domain gate. Live plans cover every selected combination up to12; wider plans reject explicitly instead of sampling. Annual searches use the existing background monitor.
Default UI now opens Live + Exact dates. Separate purpose buttons Live/Watch. Exact shows departure/return; Flexible shows departure interval/nights/optional weekdays; Year switches to Watch and hides exact dates. Added upcoming Thu–Sun weekend preset, next-week preset, source filter, streaming progress, cancel, and conversion of the last live criteria into an editable monitor. Children/infants and advanced baggage/time/cabin settings collapse by default. Removed the misleading queued once-only button from the UI; older once-only monitors still supported in backend/history. Alerts shown only in Watch mode.
Soar live quotes validate itinerary dates/routes (including metropolitan city-code airports) before display, expose leg times and reported cabin-bag count. Price basis and source remain explicit, and OctoTrip unidentified group pricing is never merged with confirmed group totals.
75 automated tests pass: auth/CSRF, complete live planning/caps, streaming before slow source completion, provider failure isolation, itinerary and group-budget checks, cancellation. Real HTTP+SQL Playwright QA passed: live results create no watch, convert-to-watch does, Exact/Flexible/Year change fields, source filter, cancel, unauthorized access. Tested390/768/1440 widths with no horizontal overflow. Screenshots are QA only. Actual source call on TLV–MUC Nov5–8 returned5 Soar offers around15s and3 OctoTrip offers around28s; these are observations, not latency guarantees. No actual booking or test Telegram message sent.

Deployment status for v4.2.0: implementation and tests complete; deploy attempt did not publish because CLI authentication was missing and the prior auth ticket is now denied. Existing production remains v4.1.0 deploy6add1e9723a476f8d6d11b6f. Await fresh Netlify user authorization, then deploy --context production --prod and verify the live-search endpoint rejects unauthenticated POST with401 and root stays login-only. No schema migration is required for v4.2.0.


## Accessible comparison v4.3.0 — 2026-10-25
Added lib/comparison.js shared model with known group-total ranking, current price validity, same-query peer groups and dollar/percentage deltas. Unknown price basis, stale observations and different itinerary/passenger/filter groups never receive false comparison deltas. Equal cheapest prices tie. Lowest overall summary identifies the chosen destination/dates and refers only to received quotes.
Live results are now a semantic table with airline, seller, source provenance, dates/leg times, stops, baggage, confirmed total or unknown basis warning, price difference, and expandable conditions/booking detail. Rates remain approximate. Refund/change eligibility shown only for booleans explicitly returned, no invented fees. Normalizers expose fare brand/flight numbers and OctoTrip leg arrival dates/times. Common carrier codes get readable airline names.
RTL numbers and time arrows use Unicode isolates. Table rows become labeled blocks on phones; user can select wide table view. Sorting by total/airline/departure, source filter, cheapest highlight and live summary update as results stream. A concise 'what you get here' disclosure explains aggregation and private monitoring, without claiming proprietary fares or market-wide cheapest coverage.
Netlify private-site injects the shared comparison model from the declared included file lib/comparison.js (raw file, avoiding minifier-dependent function serialization). It is not a public asset.
80 automated tests pass, including known/unknown/stale/tied ranking and group-baseline isolation. Real HTTP+SQL Playwright tests pass for live streaming, no accidental watch creation, explicit watch conversion, table/delta correctness, unknown-price exclusion, wide/comfortable views, sorting/source filtering, details, cancellation and private access; mobile390, tablet768, desktop1440 no page overflow. Visual QA verified phone/desktop and RTL times. No screenshots are deliverables.
Production unchanged at4.1.0. The current Netlify authorization request remains pending; its private link is shared only in chat. After owner authorization, run official netlify login --check, then deploy --context production --prod; verify published state, login-only unauthenticated root, live-search401 without auth, and included comparison model file. No schema migration is required.

## 25.10.2026 — השהיית קישורי Rift

לאחר דיווח הבעלים על NET::ERR_CERT_COMMON_NAME_INVALID, קישורי ההזמנה של Rift הושבתו זמנית. אין לשכתב דומיין או לעקוף TLS. המחירים וקישורי חיפוש ההשוואה נשארו; התוצאות מציגות הודעת הסבר. גם הצעות שמורות וכפתורי התראות ממתינות מסוננים. נדרש אימות תקינות אצל הספק לפני הפעלה מחדש. גרסה 4.3.0 הועלתה קודם בהצלחה בקומיט 9686c5c; השינוי הנוכחי הוא תיקון המשך.

## 25.10.2026 — הבהרת השוואה לאתרים חיצוניים

אזור גלוי מעל טבלת התוצאות מציג Skyscanner, Google Flights ו־KAYAK, ללא פתיחת פרטים. כל אתר מסומן כחיפוש חיצוני ללא מחיר שהתקבל אצלנו; אין דירוג או פער מדומים. התוכנית המאומתת מחזירה קישורים לכל צירוף כבר לפני פניות לספקים. בבחירת כמה צירופים יש בורר מסלול/תאריכים. הרכב וכבודה דורשים אימות חיצוני. Skyscanner דורש הסכם מסחרי ואישור, KAYAK דורש אישור שותפים; לא נוצר חשבון ולא נרכש שירות.

## 25.10.2026 — תצוגה צפופה ומחיר תחילה

לפי בקשת הבעלים הוחלפו כרטיסים גדולים בטבלה קומפקטית בעלת שלוש עמודות: מחיר כולל, טיסה ותנאים, פער מול הזול. המיון תמיד מהזול ליקר במחירים כוללים עדכניים; הצעות שבסיס מחירן אינו ידוע מופרדות בסעיף בדיקה. הפרש לכל הצעה מחושב מול המינימום באותם תאריכים והרכב; חיסכון להצעה הזולה מחושב מול ההצעה היקרה הבאה באותה קבוצת השוואה. אינו חיסכון מול מחיר שוק. הקישורים החיצוניים הוקטנו לשורה אחרי התוצאות.

הוסרו גם מגבלות התצוגה של 8 הצעות Soar ו־6 הצעות OctoTrip: עד 15 הצעות מכל מקור בתשובה שכבר התקבלה, ללא הוספת פניות לספק. 82 בדיקות עברו; בדיקת דפדפן מאמתת מיון, חיסכון, הפרדת בסיס לא מאומת ותצוגה ללא גלילת דף אופקית ב־390/768/1440 פיקסלים.

## 25.10.2026 — צבעים להשוואה

נוסף מקרא קטן ורקע לכל שורה: ירוק לזולה בתוך קבוצת השוואה שיש בה שתי הצעות לפחות, צהוב לפער עד 10%, כתום עד 25%, אדום מעל 25%. הצעה ללא בת השוואה מסומנת בכחול אפור; בסיס מחיר לא מאומת בסגול אפור בסעיף הנפרד. נשמרים הסכומים והאחוזים בטקסט. כבודה מקבלת סימון טקסט וצבע, והמקור תג צבע קטן. המיון ותנאי ההשוואה אינם משתנים.

## 25.10.2026 — מטבע אחיד ודרך המשך להזמנה

נוספה בחירת מטבע ILS/USD אחת לכל מחירי החיפוש החי, כולל הצעות לא מדורגות ועמודת הפערים. ברירת המחדל שקל; שער אחד מתגובות החיפוש מוצג ונעשה בו שימוש אחיד. אם אינו זמין אין המרה מומצאת ואין מעבר שקט לדולר בשורה אחרת; המשתמש יכול לבחור דולר. המחיר המקורי בדולר נשאר בפרטים בלבד. OctoTrip מקבל כעת את אותו שער FX של החיפוש.

לכל הצעה מוצג כפתור המשך: קישור ספק אם זמין ובתוקף; אחרת הודעה שאין קישור רכישה תקין וכפתור חיפוש חלופי ב־Skyscanner למסלול ולתאריכים, עם הסבר שאינו מבטיח את אותו מחיר. לא נפתח מחדש קישור Rift ולא נטען שאפשר לרכוש במחיר הנתון. מחיר מינימום בסיכום מסומן כ״הנמוך שנצפה״ והחיסכון כאפשרי.
