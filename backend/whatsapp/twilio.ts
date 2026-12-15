import { createHmac, timingSafeEqual } from 'node:crypto'

// The only file that talks to Twilio, the WhatsApp provider.

const REQUIRED = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_NUMBER', 'APP_URL'] as const

/** Until every setting is filled in, the website offers a demo phone instead. */
export const isWhatsAppOn = () => REQUIRED.every((name) => process.env[name])

const env = (name: (typeof REQUIRED)[number]) => process.env[name]!

export const clinicNumber = () => env('TWILIO_WHATSAPP_NUMBER')
export const appUrl = () => env('APP_URL').replace(/\/$/, '')

/** Where to log in, as written in messages. The demo phone works without APP_URL. */
export const website = () => (process.env.APP_URL ? appUrl() : 'our website')

/** The exact address entered in Twilio. Twilio includes it in the signature. */
const webhookUrl = () => `${appUrl()}/api/whatsapp`

/** Proves that a request came from Twilio. Anyone can find the webhook address. */
export function isFromTwilio(signature: string | null, params: URLSearchParams): boolean {
  if (!signature) return false
  const fields = [...params].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const text = webhookUrl() + fields.map(([key, value]) => key + value).join('')
  const expected = Buffer.from(createHmac('sha1', env('TWILIO_AUTH_TOKEN')).update(text, 'utf8').digest('base64'))
  const actual = Buffer.from(signature)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Throws if Twilio does not accept the message. */
export async function sendWhatsApp(phone: string, body: string): Promise<void> {
  const account = env('TWILIO_ACCOUNT_SID')
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${account}:${env('TWILIO_AUTH_TOKEN')}`).toString('base64')}` },
    body: new URLSearchParams({ From: `whatsapp:${clinicNumber()}`, To: `whatsapp:${phone}`, Body: body }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(`Twilio refused a message: status ${response.status}, code ${error?.code ?? 'unknown'}`)
  }
}
