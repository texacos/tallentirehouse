import { describe, expect, it, vi } from 'vitest'

vi.mock('@lovable.dev/email-js', () => ({
  EmailAPIError: class extends Error {},
  sendLovableEmail: vi.fn().mockResolvedValue(undefined),
}))

import { sendLovableEmail } from '@lovable.dev/email-js'
import { sendTemplateEmail } from './send-email'

describe('contact notifications', () => {
  it('sends to Carsten even if the caller supplies another recipient', async () => {
    vi.stubEnv('LOVABLE_API_KEY', 'test-only-key')
    try {
      await sendTemplateEmail('contact-notification', 'visitor@example.com', {
        idempotencyKey: 'contact-notification-test',
        replyTo: 'visitor@example.com',
        templateData: { name: 'Visitor', message: 'A product enquiry' },
      })
      expect(sendLovableEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'carsten@tallentirehouse.com',
          sender_domain: 'notify.tallentirehouse.com',
          reply_to: 'visitor@example.com',
          idempotency_key: 'contact-notification-test',
        }),
        expect.anything(),
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })
})