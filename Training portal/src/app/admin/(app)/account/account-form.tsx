'use client'

import { useState } from 'react'
import { Button } from '@/components/ui'
import { Spinner } from '@/components/client-ui'
import { setReceivesNotifications, updateMyName } from '../_actions/team'
import { useAction } from '../_components/use-action'
import { Toggle } from '../_components/toggle'

export function AccountForm({ id, name: initial, notifications }: { id: string; name: string; notifications: boolean }) {
  const [name, setName] = useState(initial)
  const { exec, pending } = useAction()
  return (
    <div className="space-y-5">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          await exec(() => updateMyName(name))
        }}
        className="flex items-end gap-2"
      >
        <div className="flex-1">
          <label className="label" htmlFor="a-name">
            Name
          </label>
          <input id="a-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <Button type="submit" variant="secondary" disabled={pending || name === initial}>
          {pending && <Spinner />} Save
        </Button>
      </form>
      <Toggle
        checked={notifications}
        onChange={(v) => exec(() => setReceivesNotifications(id, v))}
        label="Email me about hiring activity"
        hint="New applicants, submitted tests and interview bookings. In-app notifications always show."
      />
    </div>
  )
}
