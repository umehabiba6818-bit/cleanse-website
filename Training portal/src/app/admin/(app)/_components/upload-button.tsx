'use client'

import { useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import { Button, ProgressBar } from '@/components/ui'
import { toast } from '@/components/toaster'
import { readMediaDuration, uploadFile, UploadFailed } from '@/lib/upload-client'

type Purpose = 'module_video' | 'module_attachment' | 'scenario_attachment'

/** Picks a file, uploads it with progress, and reports the stored media id. */
export function UploadButton({
  purpose,
  accept,
  label,
  onUploaded,
  variant = 'secondary',
  size = 'md',
}: {
  purpose: Purpose
  accept: string
  label: string
  onUploaded: (r: { mediaId: string; filename: string; durationSec: number | null }) => void | Promise<void>
  variant?: 'primary' | 'secondary'
  size?: 'sm' | 'md'
}) {
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [name, setName] = useState('')
  const abort = useRef<AbortController | null>(null)

  async function handle(file: File) {
    setName(file.name)
    setProgress(0)
    abort.current = new AbortController()
    try {
      const durationSec = file.type.startsWith('video') || file.type.startsWith('audio') ? await readMediaDuration(file) : null
      const r = await uploadFile(file, { purpose, filename: file.name, durationSec, onProgress: setProgress, signal: abort.current.signal })
      await onUploaded({ mediaId: r.mediaId, filename: file.name, durationSec })
    } catch (err) {
      toast(err instanceof UploadFailed ? err.message : 'Upload failed. Please try again.', 'error')
    } finally {
      setProgress(null)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void handle(f)
        }}
      />
      {progress === null ? (
        <Button type="button" variant={variant} size={size} onClick={() => input.current?.click()}>
          <Upload className="size-4" /> {label}
        </Button>
      ) : (
        <div className="w-full max-w-sm rounded-xl border border-line bg-white p-3">
          <div className="mb-2 flex items-center justify-between gap-2 text-sm">
            <span className="truncate font-medium">{name}</span>
            <span className="flex items-center gap-2 text-xs text-muted tabular-nums">
              {Math.round(progress * 100)}%
              <button type="button" onClick={() => abort.current?.abort()} aria-label="Cancel upload" className="rounded p-0.5 hover:bg-slate-100">
                <X className="size-3.5" />
              </button>
            </span>
          </div>
          <ProgressBar value={progress * 100} label="Upload progress" />
        </div>
      )}
    </div>
  )
}
