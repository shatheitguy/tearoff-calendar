// UI language. English text is the key; Tamil and Arabic translations fall back to it.
// The current language is module state (set by the settings provider) so plain helpers
// such as date formatters can use it; screens re-render through the settings context.

export type Lang = 'en' | 'ta' | 'ar';
let current: Lang = 'en';
export const setLang = (l: Lang) => {
  current = l;
};
export const getLang = () => current;

/** Device language → one we support (English otherwise). */
export function systemLang(): Lang {
  let loc = '';
  try {
    loc = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
  } catch {}
  if (/^ta\b/i.test(loc)) return 'ta';
  if (/^ar\b/i.test(loc)) return 'ar';
  return 'en';
}

type Dict = Record<string, string>;

const ta: Dict = {
  Today: 'இன்று', Tomorrow: 'நாளை', Calendars: 'நாள்காட்டிகள்', Settings: 'அமைப்புகள்', Done: 'முடிந்தது', Cancel: 'ரத்து', Close: 'மூடு',
  'Sync now': 'இப்போது ஒத்திசை', 'Sync Now': 'இப்போது ஒத்திசை', Syncing: 'ஒத்திசைக்கிறது',
  'New event': 'புதிய நிகழ்வு', 'New Event': 'புதிய நிகழ்வு', 'Edit Event': 'நிகழ்வைத் திருத்து', Edit: 'திருத்து',
  'Day view': 'நாள் பார்வை', 'Month view': 'மாதப் பார்வை', 'Timeline': 'நேர வரிசை', 'Daily page': 'தினசரி தாள்',
  'Previous year': 'முந்தைய ஆண்டு', 'Next year': 'அடுத்த ஆண்டு', 'No Events': 'நிகழ்வுகள் இல்லை', 'Add event at time': 'இந்த நேரத்தில் நிகழ்வைச் சேர்',
  Title: 'தலைப்பு', 'Location or Video Call': 'இடம் அல்லது வீடியோ அழைப்பு', 'All-day': 'நாள் முழுவதும்', 'all-day': 'நாள் முழுவதும்',
  Starts: 'தொடக்கம்', Ends: 'முடிவு', Repeat: 'மீண்டும்', Alert: 'நினைவூட்டல்', 'Second Alert': 'இரண்டாவது நினைவூட்டல்', Calendar: 'நாள்காட்டி',
  URL: 'இணைப்பு', Notes: 'குறிப்புகள்', Never: 'ஒருபோதும் இல்லை', 'Every Day': 'தினமும்', 'Every Week': 'வாரந்தோறும்',
  'Every Month': 'மாதந்தோறும்', 'Every Year': 'ஆண்டுதோறும்', Custom: 'தனிப்பயன்', None: 'இல்லை',
  'Repeats every day': 'தினமும் மீண்டும் வரும்', 'Repeats every week': 'வாரந்தோறும் மீண்டும் வரும்', 'Repeats every month': 'மாதந்தோறும் மீண்டும் வரும்',
  'Repeats every year': 'ஆண்டுதோறும் மீண்டும் வரும்', 'This is a repeating event.': 'இது மீண்டும் வரும் நிகழ்வு.',
  'Delete Event': 'நிகழ்வை நீக்கு', 'Delete This Event Only': 'இந்த நிகழ்வை மட்டும் நீக்கு', 'Delete All Events': 'எல்லா நிகழ்வுகளையும் நீக்கு',
  'At time of event': 'நிகழ்வு நேரத்தில்', 'At end of event': 'நிகழ்வு முடிவில்', '5 minutes before': '5 நிமிடம் முன்', '10 minutes before': '10 நிமிடம் முன்',
  '15 minutes before': '15 நிமிடம் முன்', '30 minutes before': '30 நிமிடம் முன்', '1 hour before': '1 மணி நேரம் முன்', '2 hours before': '2 மணி நேரம் முன்',
  '1 day before': '1 நாள் முன்', '2 days before': '2 நாள் முன்', '1 week before': '1 வாரம் முன்', 'On day of event (9 AM)': 'நிகழ்வு நாளில் (காலை 9)',
  '1 day before (9 AM)': '1 நாள் முன் (காலை 9)', '2 days before (9 AM)': '2 நாள் முன் (காலை 9)', '1 week before (9 AM)': '1 வாரம் முன் (காலை 9)',
  'Add iCloud Account': 'iCloud கணக்கைச் சேர்', 'Remove Account': 'கணக்கை நீக்கு', Remove: 'நீக்கு', 'Remove iCloud? Events stay in iCloud.': 'iCloud-ஐ நீக்கவா? நிகழ்வுகள் iCloud-இல் இருக்கும்.',
  'No calendars': 'நாள்காட்டிகள் இல்லை', 'Loading calendars…': 'நாள்காட்டிகள் ஏற்றப்படுகின்றன…',
  'Sync with the same calendars you see on your iPhone, iPad and Mac.': 'உங்கள் iPhone, iPad, Mac-இல் உள்ள அதே நாள்காட்டிகளுடன் ஒத்திசைக்கவும்.',
  Reminders: 'நினைவூட்டல்கள்', 'Event Alerts': 'நிகழ்வு நினைவூட்டல்கள்', 'Open Settings': 'அமைப்புகளைத் திற',
  'Never synced': 'இன்னும் ஒத்திசைக்கவில்லை', 'Updated just now': 'இப்போதுதான் புதுப்பிக்கப்பட்டது', 'Updated {n} min ago': '{n} நிமிடம் முன் புதுப்பிக்கப்பட்டது',
  'Updated {n} hr ago': '{n} மணி நேரம் முன் புதுப்பிக்கப்பட்டது', 'Updated {d}': '{d} அன்று புதுப்பிக்கப்பட்டது',
  Noon: 'நண்பகல்', from: 'முதல்', to: 'வரை',
  // daily page
  'Day {n} of the year': 'ஆண்டின் {n}-ஆம் நாள்', '{n} days left': 'இன்னும் {n} நாட்கள்', Sunrise: 'சூரிய உதயம்', Sunset: 'சூரிய அஸ்தமனம்',
  'Tamil calendar': 'தமிழ் நாள்காட்டி', 'Tamil panchangam': 'தமிழ் பஞ்சாங்கம்', 'Hijri calendar': 'ஹிஜ்ரி நாள்காட்டி', 'Prayer times': 'தொழுகை நேரங்கள்',
  Tithi: 'திதி', Nakshatra: 'நட்சத்திரம்', Yogam: 'யோகம்', Karanam: 'கரணம்', 'Rahu kalam': 'ராகு காலம்', Yamagandam: 'எமகண்டம்', Kuligai: 'குளிகை',
  Chandrashtamam: 'சந்திராஷ்டமம்', until: 'வரை', 'then': 'பின்', 'Your events': 'உங்கள் நிகழ்வுகள்', 'Pull the page down to tear it off': 'அடுத்த நாளுக்கு பக்கத்தைக் கீழே இழுத்துக் கிழிக்கவும்', 'Happy New Year': 'புத்தாண்டு நல்வாழ்த்துகள்',
  Theme: 'தீம்', Light: 'வெளிர்', Dark: 'இருள்', About: 'பற்றி', Version: 'பதிப்பு', 'Check for updates': 'புதுப்பிப்புகளைச் சரிபார்', 'Checking…': 'சரிபார்க்கிறது…',
  'Update available': 'புதுப்பிப்பு உள்ளது', 'Version {v} is ready to download.': 'பதிப்பு {v} பதிவிறக்கத் தயார்.', 'You have {v}.': 'உங்களிடம் {v} உள்ளது.',
  Later: 'பிறகு', Download: 'பதிவிறக்கு', "You're up to date": 'சமீபத்திய பதிப்பு உள்ளது', 'Version {v} is the latest.': 'பதிப்பு {v} தான் சமீபத்தியது.',
  'Could not check for updates. Check your internet connection.': 'புதுப்பிப்புகளைச் சரிபார்க்க முடியவில்லை. இணைய இணைப்பைச் சரிபார்க்கவும்.',
  Fajr: 'ஃபஜ்ர்', Dhuhr: 'லுஹர்', Asr: 'அஸர்', Maghrib: 'மஃரிப்', Isha: 'இஷா',
  'Prayer times need an internet connection the first time each month.': 'ஒவ்வொரு மாதமும் முதல் முறை தொழுகை நேரங்களுக்கு இணைய இணைப்பு தேவை.',
  // settings
  Language: 'மொழி', 'System': 'கணினி', 'Accent colour': 'முதன்மை நிறம்', Location: 'இடம்', 'Automatic (time zone)': 'தானியங்கி (நேர மண்டலம்)',
  'Show Tamil date': 'தமிழ் தேதியைக் காட்டு', 'Show panchangam details': 'பஞ்சாங்க விவரங்களைக் காட்டு',
  'Show Hijri date': 'ஹிஜ்ரி தேதியைக் காட்டு', 'Hijri adjustment': 'ஹிஜ்ரி திருத்தம்', 'Show prayer times': 'தொழுகை நேரங்களைக் காட்டு',
  'Prayer notifications': 'தொழுகை அறிவிப்புகள்', 'Calculation method': 'கணக்கீட்டு முறை', 'Asr time': 'அஸர் நேரம்', 'Standard (Shafi\'i, Maliki, Hanbali)': 'நிலையானது (ஷாஃபி, மாலிகி, ஹன்பலி)',
  'Hanafi': 'ஹனஃபி', Automatic: 'தானியங்கி', Appearance: 'தோற்றம்', 'Islamic': 'இஸ்லாமிய', 'Tamil': 'தமிழ்', 'English': 'ஆங்கிலம்',
  'It is time for {p}': '{p} நேரம் வந்துவிட்டது', 'A notification at each prayer time': 'ஒவ்வொரு தொழுகை நேரத்திலும் அறிவிப்பு', Next: 'அடுத்து', 'Open the app once while online to load prayer times': 'தொழுகை நேரங்களைப் பெற இணையத்துடன் செயலியை ஒருமுறை திறக்கவும்',
  "Are you sure you want to delete this event?": "இந்த நிகழ்வை நிச்சயமாக நீக்கவா?",
  "This is a repeating event. Changes apply to every event in the series.": "இது மீண்டும் வரும் நிகழ்வு. மாற்றங்கள் தொடரின் எல்லா நிகழ்வுகளுக்கும் பொருந்தும்.",
  "Notifications are turned off for this app. Turn them on in Settings to get event alerts.": "இந்த செயலிக்கு அறிவிப்புகள் அணைக்கப்பட்டுள்ளன. நினைவூட்டல்களைப் பெற அமைப்புகளில் இயக்கவும்.",
  "Shows a notification for each event alert, including alerts set on your iPhone. Open the app at least every {n} days to keep them scheduled.": "iPhone-இல் அமைத்தவை உட்பட ஒவ்வொரு நிகழ்வு நினைவூட்டலுக்கும் அறிவிப்பு காட்டும். அவற்றைத் தொடர குறைந்தது {n} நாட்களுக்கு ஒருமுறை செயலியைத் திறக்கவும்.",
  "Alerts on iCloud events are delivered by Apple Calendar. This covers events in \"On My Phone\".": "iCloud நிகழ்வுகளின் நினைவூட்டல்களை Apple Calendar வழங்கும். இது \"On My Phone\" நிகழ்வுகளுக்கானது.",
  "Sign in to iCloud Calendar": "iCloud நாள்காட்டியில் உள்நுழைக",
  "Sign In": "உள்நுழை",
  "Apple Account email": "Apple கணக்கு மின்னஞ்சல்",
  "Use your Apple Account email and an app-specific password. Your regular Apple password won't work here.": "உங்கள் Apple கணக்கு மின்னஞ்சலையும் செயலி-குறிப்பிட்ட கடவுச்சொல்லையும் பயன்படுத்தவும். சாதாரண Apple கடவுச்சொல் இங்கே வேலை செய்யாது.",
  "How to get an app-specific password": "செயலி-குறிப்பிட்ட கடவுச்சொல் பெறுவது எப்படி",
  "Open account.apple.com and sign in.": "account.apple.com-ஐத் திறந்து உள்நுழையவும்.",
  "Go to Sign-In and Security → App-Specific Passwords.": "Sign-In and Security → App-Specific Passwords-க்குச் செல்லவும்.",
  "Create one named \"Calender\" and paste it above.": "\"Calender\" என்ற பெயரில் ஒன்றை உருவாக்கி மேலே ஒட்டவும்.",
  "Open account.apple.com": "account.apple.com-ஐத் திற",
  "Browsers block direct connections to iCloud. Sign in from the iOS or Android app.": "உலாவிகள் iCloud இணைப்பைத் தடுக்கின்றன. iOS அல்லது Android செயலியில் உள்நுழையவும்.",
  "Your password is stored only on this device, in its secure storage, and sent only to Apple.": "உங்கள் கடவுச்சொல் இந்தச் சாதனத்தின் பாதுகாப்பான சேமிப்பில் மட்டுமே இருக்கும்; Apple-க்கு மட்டுமே அனுப்பப்படும்.",
};

const ar: Dict = {
  Today: 'اليوم', Tomorrow: 'غدًا', Calendars: 'التقويمات', Settings: 'الإعدادات', Done: 'تم', Cancel: 'إلغاء', Close: 'إغلاق',
  'Sync now': 'مزامنة الآن', 'Sync Now': 'مزامنة الآن', Syncing: 'جارٍ المزامنة',
  'New event': 'حدث جديد', 'New Event': 'حدث جديد', 'Edit Event': 'تعديل الحدث', Edit: 'تعديل',
  'Day view': 'عرض اليوم', 'Month view': 'عرض الشهر', Timeline: 'الجدول الزمني', 'Daily page': 'الورقة اليومية',
  'Previous year': 'السنة السابقة', 'Next year': 'السنة التالية', 'No Events': 'لا توجد أحداث', 'Add event at time': 'إضافة حدث في هذا الوقت',
  Title: 'العنوان', 'Location or Video Call': 'الموقع أو مكالمة فيديو', 'All-day': 'طوال اليوم', 'all-day': 'طوال اليوم',
  Starts: 'يبدأ', Ends: 'ينتهي', Repeat: 'تكرار', Alert: 'تنبيه', 'Second Alert': 'التنبيه الثاني', Calendar: 'التقويم',
  URL: 'الرابط', Notes: 'ملاحظات', Never: 'أبدًا', 'Every Day': 'كل يوم', 'Every Week': 'كل أسبوع', 'Every Month': 'كل شهر',
  'Every Year': 'كل سنة', Custom: 'مخصص', None: 'بلا',
  'Repeats every day': 'يتكرر كل يوم', 'Repeats every week': 'يتكرر كل أسبوع', 'Repeats every month': 'يتكرر كل شهر',
  'Repeats every year': 'يتكرر كل سنة', 'This is a repeating event.': 'هذا حدث متكرر.',
  'Delete Event': 'حذف الحدث', 'Delete This Event Only': 'حذف هذا الحدث فقط', 'Delete All Events': 'حذف كل الأحداث',
  'At time of event': 'وقت الحدث', 'At end of event': 'عند نهاية الحدث', '5 minutes before': 'قبل 5 دقائق', '10 minutes before': 'قبل 10 دقائق',
  '15 minutes before': 'قبل 15 دقيقة', '30 minutes before': 'قبل 30 دقيقة', '1 hour before': 'قبل ساعة', '2 hours before': 'قبل ساعتين',
  '1 day before': 'قبل يوم', '2 days before': 'قبل يومين', '1 week before': 'قبل أسبوع', 'On day of event (9 AM)': 'يوم الحدث (9 ص)',
  '1 day before (9 AM)': 'قبل يوم (9 ص)', '2 days before (9 AM)': 'قبل يومين (9 ص)', '1 week before (9 AM)': 'قبل أسبوع (9 ص)',
  'Add iCloud Account': 'إضافة حساب iCloud', 'Remove Account': 'إزالة الحساب', Remove: 'إزالة', 'Remove iCloud? Events stay in iCloud.': 'إزالة iCloud؟ تبقى الأحداث في iCloud.',
  'No calendars': 'لا توجد تقويمات', 'Loading calendars…': 'جارٍ تحميل التقويمات…',
  'Sync with the same calendars you see on your iPhone, iPad and Mac.': 'زامن مع نفس التقويمات الموجودة على iPhone وiPad وMac.',
  Reminders: 'التذكيرات', 'Event Alerts': 'تنبيهات الأحداث', 'Open Settings': 'فتح الإعدادات',
  'Never synced': 'لم تتم المزامنة بعد', 'Updated just now': 'تم التحديث الآن', 'Updated {n} min ago': 'تم التحديث قبل {n} دقيقة',
  'Updated {n} hr ago': 'تم التحديث قبل {n} ساعة', 'Updated {d}': 'تم التحديث {d}',
  Noon: 'الظهر', from: 'من', to: 'إلى',
  'Day {n} of the year': 'اليوم {n} من السنة', '{n} days left': 'متبقٍ {n} يومًا', Sunrise: 'الشروق', Sunset: 'الغروب',
  'Tamil calendar': 'التقويم التاميلي', 'Tamil panchangam': 'البانشانغام التاميلي', 'Hijri calendar': 'التقويم الهجري', 'Prayer times': 'مواقيت الصلاة',
  Tithi: 'تيثي', Nakshatra: 'ناكشاترا', Yogam: 'يوغا', Karanam: 'كارانا', 'Rahu kalam': 'راهو كالام', Yamagandam: 'ياماغاندام', Kuligai: 'كوليغاي',
  Chandrashtamam: 'تشاندراشتامام', until: 'حتى', then: 'ثم', 'Your events': 'أحداثك', 'Pull the page down to tear it off': 'اسحب الصفحة لأسفل لتمزيقها', 'Happy New Year': 'سنة جديدة سعيدة',
  Theme: 'المظهر', Light: 'فاتح', Dark: 'داكن', About: 'حول', Version: 'الإصدار', 'Check for updates': 'البحث عن تحديثات', 'Checking…': 'جارٍ البحث…',
  'Update available': 'يتوفر تحديث', 'Version {v} is ready to download.': 'الإصدار {v} جاهز للتنزيل.', 'You have {v}.': 'لديك {v}.',
  Later: 'لاحقًا', Download: 'تنزيل', "You're up to date": 'لديك أحدث إصدار', 'Version {v} is the latest.': 'الإصدار {v} هو الأحدث.',
  'Could not check for updates. Check your internet connection.': 'تعذر البحث عن تحديثات. تحقق من اتصالك بالإنترنت.',
  Fajr: 'الفجر', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء',
  'Prayer times need an internet connection the first time each month.': 'تحتاج مواقيت الصلاة إلى اتصال بالإنترنت أول مرة كل شهر.',
  Language: 'اللغة', System: 'النظام', 'Accent colour': 'لون التمييز', Location: 'الموقع', 'Automatic (time zone)': 'تلقائي (حسب المنطقة الزمنية)',
  'Show Tamil date': 'إظهار التاريخ التاميلي', 'Show panchangam details': 'إظهار تفاصيل البانشانغام',
  'Show Hijri date': 'إظهار التاريخ الهجري', 'Hijri adjustment': 'تعديل التاريخ الهجري', 'Show prayer times': 'إظهار مواقيت الصلاة',
  'Prayer notifications': 'إشعارات الصلاة', 'Calculation method': 'طريقة الحساب', 'Asr time': 'وقت العصر', "Standard (Shafi'i, Maliki, Hanbali)": 'الجمهور (الشافعي والمالكي والحنبلي)',
  Hanafi: 'الحنفي', Automatic: 'تلقائي', Appearance: 'المظهر', Islamic: 'إسلامي', Tamil: 'التاميلية', English: 'الإنجليزية',
  'It is time for {p}': 'حان وقت صلاة {p}', 'A notification at each prayer time': 'إشعار عند كل وقت صلاة', Next: 'التالي', 'Open the app once while online to load prayer times': 'افتح التطبيق مرة مع الاتصال بالإنترنت لتحميل مواقيت الصلاة',
  "Are you sure you want to delete this event?": "هل تريد بالتأكيد حذف هذا الحدث؟",
  "This is a repeating event. Changes apply to every event in the series.": "هذا حدث متكرر. تنطبق التغييرات على كل أحداث السلسلة.",
  "Notifications are turned off for this app. Turn them on in Settings to get event alerts.": "الإشعارات متوقفة لهذا التطبيق. فعّلها من الإعدادات لتصلك تنبيهات الأحداث.",
  "Shows a notification for each event alert, including alerts set on your iPhone. Open the app at least every {n} days to keep them scheduled.": "يعرض إشعارًا لكل تنبيه حدث، بما في ذلك التنبيهات المضبوطة على iPhone. افتح التطبيق مرة كل {n} يومًا على الأقل لتبقى مجدولة.",
  "Alerts on iCloud events are delivered by Apple Calendar. This covers events in \"On My Phone\".": "تنبيهات أحداث iCloud يرسلها تقويم Apple. هذا الخيار لأحداث \"On My Phone\".",
  "Sign in to iCloud Calendar": "تسجيل الدخول إلى تقويم iCloud",
  "Sign In": "تسجيل الدخول",
  "Apple Account email": "بريد حساب Apple",
  "Use your Apple Account email and an app-specific password. Your regular Apple password won't work here.": "استخدم بريد حساب Apple وكلمة سر خاصة بالتطبيق. كلمة سر Apple العادية لا تعمل هنا.",
  "How to get an app-specific password": "كيف تحصل على كلمة سر خاصة بالتطبيق",
  "Open account.apple.com and sign in.": "افتح account.apple.com وسجّل الدخول.",
  "Go to Sign-In and Security → App-Specific Passwords.": "انتقل إلى Sign-In and Security ← App-Specific Passwords.",
  "Create one named \"Calender\" and paste it above.": "أنشئ واحدة باسم \"Calender\" والصقها في الأعلى.",
  "Open account.apple.com": "فتح account.apple.com",
  "Browsers block direct connections to iCloud. Sign in from the iOS or Android app.": "تمنع المتصفحات الاتصال المباشر بـ iCloud. سجّل الدخول من تطبيق iOS أو Android.",
  "Your password is stored only on this device, in its secure storage, and sent only to Apple.": "تُحفظ كلمة السر على هذا الجهاز فقط في التخزين الآمن، وتُرسل إلى Apple فقط.",
};

const DICTS: Record<Lang, Dict> = { en: {}, ta, ar };

/** Translate English UI text; `{name}` placeholders are filled from vars. */
export function tr(en: string, vars?: Record<string, string | number>): string {
  let s = DICTS[current][en] ?? en;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
}

export const LOCALE = {
  en: {
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    letters: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    am: 'AM', pm: 'PM',
  },
  ta: {
    months: ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'],
    weekdays: ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'],
    letters: ['ஞா', 'தி', 'செ', 'பு', 'வி', 'வெ', 'ச'],
    am: 'AM', pm: 'PM',
  },
  ar: {
    months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    weekdays: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    letters: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'],
    am: 'ص', pm: 'م',
  },
};
export const loc = () => LOCALE[current];
