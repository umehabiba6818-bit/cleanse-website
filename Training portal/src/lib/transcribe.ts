import 'server-only'
import fs from 'node:fs/promises'
import { transcriptionConfig } from './env'

/**
 * Speech-to-text for intro and roleplay recordings (Phase 3).
 * Providers: OpenAI-compatible /audio/transcriptions, or Deepgram. Off unless configured.
 */
export function transcriptionStatus(): { ok: boolean; provider: string; reason?: string } {
  const c = transcriptionConfig()
  if (c.provider === 'openai') return c.openaiKey ? { ok: true, provider: 'openai' } : { ok: false, provider: 'openai', reason: 'OPENAI_API_KEY is missing' }
  if (c.provider === 'deepgram')
    return c.deepgramKey ? { ok: true, provider: 'deepgram' } : { ok: false, provider: 'deepgram', reason: 'DEEPGRAM_API_KEY is missing' }
  return { ok: false, provider: 'none', reason: 'TRANSCRIPTION_PROVIDER is not set' }
}

export async function transcribeFile(mp3Path: string): Promise<string> {
  const c = transcriptionConfig()
  const audio = await fs.readFile(mp3Path)
  if (c.provider === 'openai') {
    const form = new FormData()
    form.append('file', new Blob([audio], { type: 'audio/mpeg' }), 'audio.mp3')
    form.append('model', c.openaiModel)
    form.append('response_format', 'json')
    const res = await fetch(`${c.openaiBaseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${c.openaiKey}` },
      body: form,
    })
    const data = (await res.json().catch(() => ({}))) as { text?: string; error?: { message?: string } }
    if (!res.ok) throw new Error(`Transcription failed (${res.status}): ${data.error?.message || 'unknown error'}`)
    return (data.text || '').trim()
  }
  if (c.provider === 'deepgram') {
    const res = await fetch('https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&punctuate=true', {
      method: 'POST',
      headers: { Authorization: `Token ${c.deepgramKey}`, 'Content-Type': 'audio/mpeg' },
      body: audio,
    })
    const data = (await res.json().catch(() => ({}))) as {
      results?: { channels?: { alternatives?: { transcript?: string }[] }[] }
      err_msg?: string
    }
    if (!res.ok) throw new Error(`Transcription failed (${res.status}): ${data.err_msg || 'unknown error'}`)
    return (data.results?.channels?.[0]?.alternatives?.[0]?.transcript || '').trim()
  }
  throw new Error('Transcription is not configured')
}
