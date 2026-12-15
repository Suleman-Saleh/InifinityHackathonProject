// Turns common Urdu-script words into the Roman Urdu that our own code already
// understands: the emergency check, yes/no answers and the local parser. Other
// words stay as they are. Groq always receives the original message.

const WORDS: Record<string, string> = {
  // Emergencies
  'سینے': 'seene', 'سینہ': 'seene', 'چھاتی': 'chaati', 'چیسٹ': 'chest', 'درد': 'dard', 'پین': 'pain',
  'سانس': 'saans', 'مشکل': 'mushkil', 'دشواری': 'mushkil', 'دقت': 'mushkil', 'تکلیف': 'takleef', 'رک': 'ruk', 'بند': 'band',
  'بیہوش': 'behosh', 'بےہوش': 'behosh', 'خون': 'khoon', 'بہت': 'bohat', 'زہر': 'zeher', 'دل': 'dil', 'دورہ': 'daura',
  'خودکشی': 'khudkushi', 'ہارٹ': 'heart', 'اٹیک': 'attack', 'فالج': 'stroke',
  // Yes and no
  'جی': 'ji', 'ہاں': 'haan', 'ٹھیک': 'theek', 'اوکے': 'ok', 'یس': 'yes', 'کنفرم': 'confirm', 'نہیں': 'nahi', 'مت': 'mat',
  'رہنے': 'rehne', 'لیکن': 'lekin', 'مگر': 'magar',
  // Days
  'آج': 'aaj', 'کل': 'kal', 'پرسوں': 'parson', 'پیر': 'peer', 'سوموار': 'somwar', 'منگل': 'mangal', 'بدھ': 'budh',
  'جمعرات': 'jumerat', 'جمعہ': 'jumma', 'جمعے': 'jumma', 'ہفتہ': 'hafta', 'ہفتے': 'hafte', 'اتوار': 'itwar', 'منڈے': 'monday',
  'ٹیوزڈے': 'tuesday', 'وینزڈے': 'wednesday', 'ویڈنزڈے': 'wednesday', 'تھرسڈے': 'thursday', 'فرائیڈے': 'friday',
  'فرائڈے': 'friday', 'سیٹرڈے': 'saturday', 'سنڈے': 'sunday', 'اگلے': 'next', 'اگلی': 'next', 'اگلا': 'next', 'نیکسٹ': 'next',
  // Doctors
  'ڈاکٹر': 'dr', 'نادیہ': 'nadia', 'کاشف': 'kashif', 'آمنہ': 'amna', 'امنہ': 'amna', 'ڈینٹسٹ': 'dentist', 'دانت': 'daant',
  'دانتوں': 'daant', 'بچہ': 'bacha', 'بچے': 'bache', 'بچی': 'bachi', 'بخار': 'bukhar',
  // Requests
  'اپائنٹمنٹ': 'appointment', 'اپوائنٹمنٹ': 'appointment', 'اپوئنٹمنٹ': 'appointment', 'بک': 'book', 'چاہیے': 'chahiye',
  'چاہئے': 'chahiye', 'بدل': 'badal', 'تبدیل': 'tabdeel', 'شفٹ': 'shift', 'موو': 'move', 'کینسل': 'cancel', 'منسوخ': 'cancel',
  'مصروف': 'busy', 'بزی': 'busy', 'خالی': 'khali', 'فری': 'free', 'دوا': 'dawa', 'دوائی': 'dawai',
  // Small words
  'میں': 'mein', 'میری': 'meri', 'میرا': 'mera', 'مجھے': 'mujhe', 'ہے': 'hai', 'ہیں': 'hain', 'ہوں': 'hoon', 'کو': 'ko',
  'کا': 'ka', 'کی': 'ki', 'کے': 'ke', 'سے': 'se', 'پر': 'par', 'ساتھ': 'saath', 'اور': 'aur', 'کر': 'kar', 'کرو': 'karo',
  'کردو': 'kardo', 'کردیں': 'kar dein', 'دو': 'do', 'دیں': 'dein', 'بجے': 'baje', 'وقت': 'waqt', 'ٹائم': 'time', 'اسی': 'usi',
}

const HOURS = ['ایک', 'دو', 'تین', 'چار', 'پانچ', 'چھ', 'سات', 'آٹھ', 'نو', 'دس', 'گیارہ', 'بارہ']
const toHour = (word: string) => (/^\d+$/.test(word) ? word : String(HOURS.indexOf(word) + 1))
const HOUR = `(\\d{1,2}|${HOURS.join('|')})`

export const hasUrduScript = (text: string) => /[\u0600-\u06FF]/.test(text)

export function romanizeUrdu(text: string): string {
  if (!hasUrduScript(text)) return text
  return text
    .normalize('NFC')
    .replace(/[\u064B-\u0652\u0670\u200B-\u200F]/g, '') // vowel marks and invisible characters
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ۃ|ة/g, 'ہ')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/،/g, ',').replace(/۔/g, '.').replace(/؟/g, '?')
    .replace(/بے\s+ہوش/g, 'بیہوش')
    // "ساڑھے گیارہ بجے" is half past eleven.
    .replace(new RegExp(`ساڑھے\\s+${HOUR}(?:\\s+بجے)?`, 'g'), (_, h) => `${toHour(h)}:30`)
    .replace(new RegExp(`(^|\\s)${HOUR}\\s+بجے`, 'g'), (_, before, h) => `${before}${toHour(h)} baje`)
    .replace(/[\u0600-\u06FF]+/g, (word) => WORDS[word] ?? word)
}
