import { z } from 'zod'
import { withRole } from '@/backend/auth/session'
import { handleChat } from '@/backend/chat/handler'
import { loadMessages } from '@/backend/chat/store'
import type { ChatEvent } from '@/shared/chat'
import { isValidStart } from '@/shared/dates'

const Action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('message'), text: z.string().trim().min(1).max(500) }),
  z.object({ type: z.literal('pick_slot'), start: z.string().refine(isValidStart) }),
  z.object({ type: z.literal('pick_doctor'), doctorId: z.enum(['nadia', 'kashif', 'amna']) }),
  z.object({ type: z.literal('pick_appointment'), appointmentId: z.uuid() }),
  z.object({ type: z.literal('confirm'), proposalId: z.uuid() }),
  z.object({ type: z.literal('decline'), proposalId: z.uuid() }),
  z.object({
    type: z.literal('join_waitlist'), doctorId: z.enum(['nadia', 'kashif', 'amna']),
    start: z.string().refine(isValidStart), appointmentId: z.uuid().nullable(),
  }),
  z.object({ type: z.literal('take_offer'), waitId: z.uuid() }),
  z.object({ type: z.literal('leave_waitlist'), waitId: z.uuid() }),
])

export const GET = withRole('patient', async (user) => Response.json({ messages: await loadMessages(user.id) }))

/** Streams one JSON event per line, so the patient sees real progress. */
export const POST = withRole('patient', async (user, request) => {
  const action = Action.safeParse(await request.json().catch(() => null))
  if (!action.success) {
    return Response.json({ error: 'Please send a message of up to 500 characters.' }, { status: 400 })
  }
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: ChatEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
      try {
        // The work finishes even if the patient closes the page.
        for await (const event of handleChat(user.id, action.data)) {
          try { send(event) } catch { /* page closed */ }
        }
      } catch (error) {
        console.error('Chat error:', error)
        try {
          send({ type: 'error', text: 'Something went wrong. Please check My appointments before trying again.' })
        } catch { /* page closed */ }
      }
      try { controller.close() } catch { /* page closed */ }
    },
  })
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' },
  })
})
