import { z } from 'zod'
import { isValidDate } from '@/shared/dates'

export const INTENTS = [
  'book', 'reschedule', 'cancel', 'availability', 'my_appointments', 'clinic_info',
  'confirm', 'decline', 'emergency', 'privacy', 'medical_advice', 'greeting', 'other',
] as const
export type Language = 'en' | 'roman_urdu'

const date = z.string().refine(isValidDate).nullable().catch(null)

/** What the patient wants. Only a request: it never changes anything by itself. */
export const Understanding = z.object({
  intent: z.enum(INTENTS),
  is_follow_up: z.boolean(),
  doctor_id: z.enum(['nadia', 'kashif', 'amna']).nullable().catch(null),
  current_date: date, // date of the appointment being changed
  target_date: date, // new date wanted
  target_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().catch(null),
  same_time: z.boolean(),
  reason: z.string().max(200).nullable().catch(null),
  language: z.enum(['en', 'roman_urdu']),
})
export type Understanding = z.infer<typeof Understanding>

const nullable = { type: ['string', 'null'] }
/** The same shape for Groq, which forces the model to follow it. */
export const UNDERSTANDING_SCHEMA = {
  name: 'patient_request',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: Object.keys(Understanding.shape),
    properties: {
      intent: { type: 'string', enum: [...INTENTS] },
      is_follow_up: { type: 'boolean' },
      doctor_id: { type: ['string', 'null'], enum: ['nadia', 'kashif', 'amna', null] },
      current_date: nullable,
      target_date: nullable,
      target_time: nullable,
      same_time: { type: 'boolean' },
      reason: nullable,
      language: { type: 'string', enum: ['en', 'roman_urdu'] },
    },
  },
}
