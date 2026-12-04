'use client'

import { withBase } from './base-path'

export type UploadResult = { mediaId: string; uploadToken: string | null; url: string | null }

export class UploadFailed extends Error {}

/**
 * Uploads a file or recording in three steps: ask the server for an upload target,
 * send the bytes (with progress), then confirm. Works with local and S3 storage.
 */
export async function uploadFile(
  file: Blob,
  opts: {
    purpose: 'intro' | 'resume' | 'roleplay' | 'module_video' | 'module_attachment' | 'scenario_attachment'
    filename: string
    durationSec?: number | null
    onProgress?: (fraction: number) => void
    signal?: AbortSignal
  },
): Promise<UploadResult> {
  const initRes = await fetch(withBase('/api/uploads/init'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ purpose: opts.purpose, filename: opts.filename, size: file.size, contentType: file.type || undefined }),
    signal: opts.signal,
  })
  const init = await initRes.json().catch(() => ({}))
  if (!initRes.ok) throw new UploadFailed(init.error || 'Upload could not start.')

  const { mediaId, uploadToken, upload } = init as {
    mediaId: string
    uploadToken: string | null
    upload: { url: string; method: 'PUT'; headers: Record<string, string> }
  }
  const sameOrigin = upload.url.startsWith('/')

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(upload.method, upload.url)
    for (const [k, v] of Object.entries(upload.headers)) xhr.setRequestHeader(k, v)
    if (sameOrigin && uploadToken) xhr.setRequestHeader('x-upload-token', uploadToken)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve()
      else {
        let msg = 'Upload failed. Please try again.'
        try {
          msg = JSON.parse(xhr.responseText).error || msg
        } catch {
          // Not JSON: a proxy in front of the app refused it, most often for size (HTTP 413).
          if (xhr.status === 413) msg = 'This file is too large to upload over this connection. Try a smaller file, or add a YouTube or Vimeo link instead.'
        }
        reject(new UploadFailed(msg))
      }
    }
    xhr.onerror = () => reject(new UploadFailed('Network error during upload. Check your connection and try again.'))
    xhr.onabort = () => reject(new UploadFailed('Upload cancelled.'))
    opts.signal?.addEventListener('abort', () => xhr.abort())
    xhr.send(file)
  })

  const doneRes = await fetch(withBase(`/api/uploads/${mediaId}/complete`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(uploadToken ? { 'x-upload-token': uploadToken } : {}) },
    body: JSON.stringify({ durationSec: opts.durationSec ?? null }),
  })
  const done = await doneRes.json().catch(() => ({}))
  if (!doneRes.ok) throw new UploadFailed(done.error || 'Upload could not be confirmed.')
  opts.onProgress?.(1)
  return { mediaId, uploadToken, url: done.url ?? null }
}

/** Reads the duration of a local media file (seconds) or null. */
export function readMediaDuration(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const el = document.createElement(file.type.startsWith('audio') ? 'audio' : 'video')
    el.preload = 'metadata'
    const done = (v: number | null) => {
      URL.revokeObjectURL(url)
      resolve(v)
    }
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration)) return done(el.duration)
      // Some WEBM files report Infinity until seeked to the end.
      el.currentTime = 1e9
      el.ontimeupdate = () => {
        el.ontimeupdate = null
        done(Number.isFinite(el.duration) ? el.duration : null)
      }
    }
    el.onerror = () => done(null)
    setTimeout(() => done(null), 8000)
    el.src = url
  })
}
