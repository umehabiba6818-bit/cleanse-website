'use client'

import { useState } from 'react'
import { BellOff, Check, Copy, MailPlus, UserPlus, X } from 'lucide-react'
import { Avatar, Badge, Button, Card, cx } from '@/components/ui'
import { Modal, Spinner } from '@/components/client-ui'
import { toast } from '@/components/toaster'
import { approveAccessRequest, changeRole, declineAccessRequest, inviteAdmin, resendInvite, setAdminActive, setReceivesNotifications } from '../_actions/team'
import { useAction } from '../_components/use-action'

type Request = { id: string; name: string; email: string; asked: string }
type Row = { id: string; name: string; email: string; role: 'owner' | 'reviewer'; isActive: boolean; invited: boolean; notifications: boolean; lastLogin: string | null }

export function TeamList({
  requests,
  rows,
  me,
  emailOn,
  roles,
}: {
  requests: Request[]
  rows: Row[]
  me: string
  emailOn: boolean
  roles: Record<'owner' | 'reviewer', string>
}) {
  const { exec, pending } = useAction()
  // The role each request will get when approved; Reviewer unless the owner picks otherwise.
  const [grant, setGrant] = useState<Record<string, string>>({})
  const [inviting, setInviting] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', role: 'reviewer' })
  const [link, setLink] = useState<string | null>(null)

  return (
    <>
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        {(['owner', 'reviewer'] as const).map((r) => (
          <div key={r} className="rounded-2xl border border-line bg-white p-4">
            <Badge tone={r === 'owner' ? 'navy' : 'blue'}>{r === 'owner' ? 'Owner' : 'Reviewer'}</Badge>
            <p className="mt-2 text-sm text-muted">{roles[r]}</p>
          </div>
        ))}
      </div>
      {requests.length > 0 && (
        <Card className="mb-5 border-amber-200">
          <div className="border-b border-amber-200 bg-amber-50/70 px-5 py-4 sm:px-6">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold">
              Access requests <Badge tone="amber">{requests.length}</Badge>
            </h3>
            <p className="mt-0.5 text-sm text-muted">They signed up on the team sign-up page. They can&apos;t sign in until you approve them.</p>
          </div>
          <ul className="divide-y divide-line">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6">
                <Avatar name={r.name} size={38} />
                <div className="min-w-[200px] flex-1">
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-sm text-muted">
                    {r.email} · asked {r.asked}
                  </div>
                </div>
                <select
                  className="input h-9 w-auto text-sm"
                  value={grant[r.id] ?? 'reviewer'}
                  disabled={pending}
                  onChange={(e) => setGrant({ ...grant, [r.id]: e.target.value })}
                  aria-label={`Role to give ${r.name}`}
                >
                  <option value="reviewer">Reviewer</option>
                  <option value="owner">Owner</option>
                </select>
                <div className="flex gap-1">
                  <Button size="sm" variant="success" disabled={pending} onClick={() => exec(() => approveAccessRequest(r.id, grant[r.id] ?? 'reviewer'))}>
                    <Check className="size-4" /> Approve
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-600" disabled={pending} onClick={() => exec(() => declineAccessRequest(r.id))}>
                    <X className="size-4" /> Decline
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
          <h3 className="text-[15px] font-semibold">{rows.length} members</h3>
          <Button size="sm" onClick={() => setInviting(true)}>
            <UserPlus className="size-4" /> Invite someone
          </Button>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className={cx('flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6', !r.isActive && 'bg-slate-50/70')}>
              <Avatar name={r.name} size={38} />
              <div className="min-w-[200px] flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.name}</span>
                  {r.id === me && <Badge>You</Badge>}
                  {r.invited && <Badge tone="amber">Invite pending</Badge>}
                  {!r.isActive && <Badge tone="red">No access</Badge>}
                  {!r.notifications && (
                    <span title="Email notifications off" className="text-slate-400">
                      <BellOff className="size-3.5" />
                    </span>
                  )}
                </div>
                <div className="text-sm text-muted">
                  {r.email}
                  {r.lastLogin && ` · last signed in ${r.lastLogin}`}
                </div>
              </div>
              <select
                className="input h-9 w-auto text-sm"
                value={r.role}
                disabled={r.id === me || pending}
                onChange={(e) => exec(() => changeRole(r.id, e.target.value))}
                aria-label={`Role for ${r.name}`}
              >
                <option value="owner">Owner</option>
                <option value="reviewer">Reviewer</option>
              </select>
              <div className="flex gap-1">
                {r.invited && r.isActive && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={async () => {
                      const res = await exec(() => resendInvite(r.id), { success: false })
                      if (res) {
                        if (res.link) setLink(res.link)
                        else toast('Invite sent again')
                      }
                    }}
                  >
                    <MailPlus className="size-4" /> Resend
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => exec(() => setReceivesNotifications(r.id, !r.notifications))}>
                  {r.notifications ? 'Mute emails' : 'Unmute'}
                </Button>
                {r.id !== me && (
                  <Button size="sm" variant="ghost" className={r.isActive ? 'text-red-600' : ''} disabled={pending} onClick={() => exec(() => setAdminActive(r.id, !r.isActive))}>
                    {r.isActive ? 'Remove access' : 'Restore access'}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Modal open={inviting} onClose={() => !pending && setInviting(false)} title="Invite a team member" description="They get an email with a link to set their password.">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            const res = await exec(() => inviteAdmin(form), { success: false })
            if (res) {
              setInviting(false)
              setForm({ name: '', email: '', role: 'reviewer' })
              if (res.link) setLink(res.link)
              else toast('Invitation sent')
            }
          }}
        >
          <div>
            <label className="label" htmlFor="i-name">
              Name
            </label>
            <input id="i-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="i-email">
              Email
            </label>
            <input id="i-email" type="email" className="input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <fieldset>
            <legend className="label">Role</legend>
            <div className="grid gap-2">
              {(['reviewer', 'owner'] as const).map((r) => (
                <label key={r} className={cx('flex cursor-pointer gap-3 rounded-xl border p-3 text-sm', form.role === r ? 'border-brand-400 bg-brand-50/60' : 'border-line')}>
                  <input type="radio" name="role" checked={form.role === r} onChange={() => setForm({ ...form, role: r })} className="mt-0.5 size-4 accent-brand-600" />
                  <span>
                    <span className="font-semibold">{r === 'owner' ? 'Owner' : 'Reviewer'}</span>
                    <span className="block text-muted">{roles[r]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {!emailOn && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No email provider is connected, so you’ll get the invite link to pass on yourself.</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setInviting(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />} Send invite
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!link} onClose={() => setLink(null)} title="Share this invite link" description="Email isn’t connected, so send this link to them yourself. It works once and expires in 7 days.">
        <div className="flex gap-2">
          <input readOnly value={link ?? ''} className="input font-mono text-xs" onFocus={(e) => e.target.select()} aria-label="Invite link" />
          <Button
            variant="secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(link ?? '')
              toast('Link copied')
            }}
          >
            <Copy className="size-4" />
          </Button>
        </div>
      </Modal>
    </>
  )
}
