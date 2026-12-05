import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import { CONTACT_RECIPIENT } from '../contact-schema'
import type { TemplateEntry } from './registry'

interface Row { label: string; value: string; strong?: boolean }
interface Props { period?: string; rows?: Row[]; note?: string; link?: string }

function MonthlyReport({ period = '', rows = [], note = '', link = 'https://tallentirehouse.com/admin/reports' }: Props) {
  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>Monthly report for {period}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Text style={brand}>TALLENTIRE HOUSE</Text>
          <Heading style={heading}>Monthly report: {period}</Heading>
          {rows.map((r) => (
            <Text key={r.label} style={r.strong ? strongRow : row}>{r.label}: {r.value}</Text>
          ))}
          {note && <Text style={small}>{note}</Text>}
          <Button href={link} style={button}>Open the full report and Excel download</Button>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: MonthlyReport,
  subject: (d: Record<string, any>) => `Monthly report ${d.period ?? ''} — Tallentire House`,
  displayName: 'Monthly sales report',
  to: CONTACT_RECIPIENT,
  previewData: { period: 'November 2026', rows: [{ label: 'Net sales', value: 'LKR 1,250,000.00' }, { label: 'Gross profit', value: 'LKR 540,000.00', strong: true }] },
} satisfies TemplateEntry

const body = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', color: '#302921' }
const container = { maxWidth: '600px', padding: '32px 24px' }
const brand = { fontSize: '12px', color: '#766957' }
const heading = { fontFamily: 'Georgia, serif', fontSize: '28px', fontWeight: '400' }
const row = { margin: '4px 0', fontSize: '14px' }
const strongRow = { ...row, fontWeight: '700' }
const small = { fontSize: '12px', color: '#766957', paddingTop: '12px' }
const button = { backgroundColor: '#302921', color: '#ffffff', padding: '12px 20px', marginTop: '20px', fontSize: '14px' }
