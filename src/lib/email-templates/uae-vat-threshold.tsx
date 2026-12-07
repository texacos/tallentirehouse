import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import { CONTACT_RECIPIENT } from '../contact-schema'
import type { TemplateEntry } from './registry'

interface Props { total?: string; threshold?: string }

function UaeVatThreshold({ total = '', threshold = 'USD 102,000.00' }: Props) {
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>Website sales have passed the UAE VAT registration threshold</Preview>
      <Body style={body}>
        <Container style={container}>
          <Text style={brand}>TALLENTIRE HOUSE</Text>
          <Heading style={heading}>UAE VAT threshold passed</Heading>
          <Text style={row}>Website sales this financial year (since 1 January) are now {total}, above the UAE mandatory VAT registration threshold of {threshold} (AED 375,000).</Text>
          <Text style={row}>Please check with your accountant about registering the UAE company for VAT.</Text>
          <Button href="https://tallentirehouse.com/admin/reports?source=website" style={button}>Open website report</Button>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: UaeVatThreshold,
  subject: 'UAE VAT threshold passed — Tallentire House',
  displayName: 'UAE VAT threshold alert',
  to: CONTACT_RECIPIENT,
  previewData: { total: 'USD 102,450.00', threshold: 'USD 102,000.00' },
} satisfies TemplateEntry

const body = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', color: '#302921' }
const container = { maxWidth: '600px', padding: '32px 24px' }
const brand = { fontSize: '12px', color: '#766957' }
const heading = { fontFamily: 'Georgia, serif', fontSize: '28px', fontWeight: '400' }
const row = { margin: '8px 0', fontSize: '14px' }
const button = { backgroundColor: '#302921', color: '#ffffff', padding: '12px 20px', marginTop: '20px', fontSize: '14px' }
