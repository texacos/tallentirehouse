import { Body, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import { CONTACT_RECIPIENT } from '../contact-schema'
import type { TemplateEntry } from './registry'

interface Props {
  name?: string
  email?: string
  phone?: string
  message?: string
  createdAt?: string
}

function ContactNotification({ name = 'Visitor', email = '', phone = '', message = '', createdAt = '' }: Props) {
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>New enquiry from {name}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Text style={brand}>TALLENTIRE HOUSE</Text>
          <Heading style={heading}>New contact enquiry</Heading>
          <Text><strong>Name:</strong> {name}</Text>
          <Text><strong>Email:</strong> {email || 'Not provided'}</Text>
          <Text><strong>Phone:</strong> {phone || 'Not provided'}</Text>
          <Text style={messageStyle}>{message}</Text>
          {createdAt && <Text style={dateStyle}>{createdAt}</Text>}
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: ContactNotification,
  subject: 'New Contact Form Submission — Tallentire House',
  displayName: 'Contact enquiry notification',
  to: CONTACT_RECIPIENT,
  previewData: {
    name: 'Sample visitor',
    email: 'visitor@example.com',
    message: 'I would like to enquire about one of your fabrics.',
  },
} satisfies TemplateEntry

const body = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', color: '#302921' }
const container = { maxWidth: '600px', padding: '32px 24px' }
const brand = { fontSize: '12px', color: '#766957' }
const heading = { fontFamily: 'Georgia, serif', fontSize: '28px', fontWeight: '400' }
const messageStyle = { whiteSpace: 'pre-wrap' as const, lineHeight: '24px', padding: '20px 0' }
const dateStyle = { fontSize: '12px', color: '#766957' }