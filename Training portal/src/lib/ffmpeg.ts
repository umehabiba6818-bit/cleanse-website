import 'server-only'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

/**
 * Locates ffmpeg: FFMPEG_PATH, then the bundled ffmpeg-static binary, then `ffmpeg` on PATH.
 * Compression is skipped (and recorded as skipped) if none is available.
 */
let resolved: string | null | undefined

export function ffmpegPath(): string | null {
  if (resolved !== undefined) return resolved
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) return (resolved = process.env.FFMPEG_PATH)
  try {
    const req = createRequire(path.join(process.cwd(), 'package.json'))
    const p = req('ffmpeg-static') as string | null
    if (p && fs.existsSync(p)) return (resolved = p)
  } catch {
    /* optional dependency not installed */
  }
  return (resolved = process.env.FFMPEG_DISABLE_PATH_LOOKUP ? null : 'ffmpeg')
}

export function runFfmpeg(args: string[], timeoutMs = 30 * 60_000): Promise<{ code: number; stderr: string }> {
  const bin = ffmpegPath()
  if (!bin) return Promise.reject(new Error('ffmpeg is not available'))
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ['-hide_banner', '-nostdin', ...args], { windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (d) => {
      stderr += d.toString()
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000)
    })
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code: code ?? -1, stderr })
    })
  })
}

function parseClock(h: string, m: string, s: string) {
  return Number(h) * 3600 + Number(m) * 60 + Number(s)
}

/** Reads the real duration (seconds) of a media file, or null. */
export async function probeDuration(file: string): Promise<number | null> {
  // Decode the whole file to a null muxer: reliable even for recorder WEBM files without a duration header.
  const { stderr } = await runFfmpeg(['-i', file, '-f', 'null', '-'], 10 * 60_000)
  const times = [...stderr.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
  if (times.length) {
    const last = times[times.length - 1]
    return parseClock(last[1], last[2], last[3])
  }
  const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr)
  return d ? parseClock(d[1], d[2], d[3]) : null
}

export function hasVideoStream(stderr: string) {
  return /Stream #\d+:\d+.*: Video:/.test(stderr) && !/Video: (png|mjpeg).*attached pic/.test(stderr)
}

/**
 * Compresses a recording or training video to H.264/AAC MP4 (plays on every phone and browser),
 * or audio to AAC M4A. Returns the output kind and duration.
 */
export async function transcode(
  input: string,
  outDir: string,
  opts: { maxHeight: number; crf: number },
): Promise<{ output: string; kind: 'video' | 'audio'; duration: number | null }> {
  const info = await runFfmpeg(['-i', input], 60_000)
  const isVideo = hasVideoStream(info.stderr)
  const hasAudio = /Stream #\d+:\d+.*: Audio:/.test(info.stderr)
  if (isVideo) {
    const output = path.join(outDir, 'out.mp4')
    const args = [
      '-y',
      '-i',
      input,
      '-map',
      '0:v:0',
      ...(hasAudio ? ['-map', '0:a:0'] : []),
      '-vf',
      `scale=-2:'min(${opts.maxHeight},ih)'`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      String(opts.crf),
      '-pix_fmt',
      'yuv420p',
      ...(hasAudio ? ['-c:a', 'aac', '-b:a', '96k', '-ac', '2'] : []),
      '-movflags',
      '+faststart',
      output,
    ]
    const res = await runFfmpeg(args)
    if (res.code !== 0) throw new Error(`ffmpeg failed: ${res.stderr.slice(-500)}`)
    return { output, kind: 'video', duration: await probeDuration(output) }
  }
  if (!hasAudio) throw new Error('No audio or video stream found')
  const output = path.join(outDir, 'out.m4a')
  const res = await runFfmpeg(['-y', '-i', input, '-vn', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', output])
  if (res.code !== 0) throw new Error(`ffmpeg failed: ${res.stderr.slice(-500)}`)
  return { output, kind: 'audio', duration: await probeDuration(output) }
}

/** Small mono MP3 used for transcription services. */
export async function extractSpeechAudio(input: string, output: string) {
  const res = await runFfmpeg(['-y', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', output])
  if (res.code !== 0) throw new Error(`ffmpeg failed: ${res.stderr.slice(-300)}`)
}
