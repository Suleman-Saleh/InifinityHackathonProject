import { describe, expect, it } from 'vitest'
import { isEmergency } from '@/backend/ai/emergency'
import { detectLanguage, parseLocally } from '@/backend/ai/local-parser'
import { romanizeUrdu } from '@/backend/ai/urdu-script'
import { isNo, isYes } from '@/backend/chat/yes-no'

const TODAY = '2026-12-15'

describe('Urdu script', () => {
  it('leaves English and Roman Urdu alone', () => {
    expect(romanizeUrdu('parson busy hoon, Friday kar do')).toBe('parson busy hoon, Friday kar do')
  })
  it.each([
    'میرے سینے میں شدید درد ہے', 'سینے میں درد ہو رہا ہے', 'سانس نہیں آ رہی', 'مجھے سانس لینے میں بہت مشکل ہو رہی ہے',
    'وہ بے ہوش ہو گئے ہیں', 'خون نہیں رک رہا', 'دل کا دورہ پڑا ہے', 'ہارٹ اٹیک', 'خودکشی',
  ])('emergency: %s', (text) => expect(isEmergency(text)).toBe(true))
  it.each(['مجھے بخار ہے', 'دانت میں درد ہے، ڈینٹسٹ چاہیے', 'میری اپائنٹمنٹ جمعہ کو کر دیں'])(
    'not an emergency: %s', (text) => expect(isEmergency(text)).toBe(false))

  it('understands clear yes and no answers', () => {
    for (const t of ['جی ہاں', 'ہاں', 'ٹھیک ہے', 'جی ہاں کر دیں', 'کنفرم']) expect(isYes(t, 'RESCHEDULE'), t).toBe(true)
    for (const t of ['نہیں', 'نہیں رہنے دیں', 'رہنے دو']) expect(isNo(t, 'RESCHEDULE'), t).toBe(true)
  })
  it('never takes a yes with extra or unknown words as a plain yes', () => {
    for (const t of ['ہاں لیکن پیر کو', 'جی نہیں', 'ہاں ۱۲ بجے', 'ہاں مگر شام کو', 'ٹھیک نہیں ہے', 'ہاں دوپہر']) {
      expect(isYes(t, 'RESCHEDULE'), t).toBe(false)
    }
  })
  it.each([
    ['پرسوں مصروف ہوں، جمعہ کو کر دیں', { intent: 'reschedule', current_date: '2026-12-17', target_date: '2026-12-18' }],
    ['کل ڈینٹسٹ کے ساتھ چار بجے اپائنٹمنٹ چاہیے', { intent: 'book', doctor_id: 'kashif', target_date: '2026-12-16', target_time: '16:00' }],
    ['میری اپائنٹمنٹ پیر کو ساڑھے گیارہ بجے شفٹ کر دیں', { intent: 'reschedule', target_date: '2026-12-21', target_time: '11:30' }],
    ['ڈاکٹر نادیہ کے ساتھ بدھ ۱۱ بجے بک کر دیں', { intent: 'book', doctor_id: 'nadia', target_date: '2026-12-16', target_time: '11:00' }],
    ['میری اپائنٹمنٹ کینسل کر دیں', { intent: 'cancel' }],
  ])('works without AI: %s', (text, expected) => {
    expect(parseLocally(text, TODAY, false)).toMatchObject({ ...expected, language: 'roman_urdu' })
  })
  it('replies in Roman Urdu', () => expect(detectLanguage('السلام علیکم')).toBe('roman_urdu'))
})
