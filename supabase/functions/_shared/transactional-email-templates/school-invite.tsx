import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'
import { BrandHeader } from './brand-header.tsx'

interface Props { groupName?: string; inviteUrl?: string }
const PRIMARY = '#22c55e'; const INK = '#0f1115'; const MUTED = '#64748b'

const Email = ({ groupName = 'your class', inviteUrl = 'https://linguascript.co.uk/auth' }: Props) => (
  <Html lang="en"><Head /><Preview>{`You've been invited to ${groupName} on LinguaScript`}</Preview>
    <Body style={main}><Container style={container}>
      <BrandHeader />
      <Heading style={h}>You're invited to a class</Heading>
      <Text style={p}>Your teacher has invited you to join <strong>{groupName}</strong> on LinguaScript.</Text>
      <Text style={p}>Click the button below, then sign up or log in with this email address to join.</Text>
      <Section style={{ textAlign: 'center', padding: '24px 0' }}>
        <Button href={inviteUrl} style={cta}>Join the class</Button>
      </Section>
      <Text style={p}>If the button does not work, copy this link into your browser: {inviteUrl}</Text>
      <Hr style={hr} />
      <Text style={footer}>You received this because a teacher invited this email address to LinguaScript.</Text>
    </Container></Body></Html>
)

export const template = {
  component: Email,
  subject: (d: Props) => `You're invited to ${d?.groupName ?? 'a class'} on LinguaScript`,
  displayName: 'School invite',
  previewData: { groupName: 'b1', inviteUrl: 'https://linguascript.co.uk/auth?invite=example' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Inter, -apple-system, sans-serif' }
const container = { padding: '32px 28px', maxWidth: '560px', margin: '0 auto' }
const h = { color: INK, fontSize: '24px', fontWeight: 700, margin: '8px 0 16px' }
const p = { color: INK, fontSize: '15px', lineHeight: '24px', margin: '0 0 8px' }
const cta = { backgroundColor: PRIMARY, color: '#fff', padding: '12px 24px', borderRadius: '10px', fontWeight: 600, fontSize: '15px', textDecoration: 'none' }
const hr = { borderColor: '#e2e8f0', margin: '24px 0' }
const footer = { color: MUTED, fontSize: '12px', lineHeight: '18px', margin: 0 }
