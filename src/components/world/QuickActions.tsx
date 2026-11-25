import React from 'react'
import { Check, Copy, Download, Mail, PanelsTopLeft } from 'lucide-react'
import { RESUME, STATIC_HOME } from '@/consts'
import { useCopyEmail } from './useCopyEmail'

interface QuickActionsProps {
  email: string
  /** The browser has no GPU, so the 3D view will be choppy */
  lowPower?: boolean
}

const BASE =
  'inline-flex min-h-9 items-center touch:min-h-11 justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300'
const QUIET = `${BASE} border-white/12 bg-white/[0.05] text-zinc-100 hover:border-white/30 hover:bg-white/10`

/** Left-hand shortcuts under the name: static site, resume, email, copy email. */
export const QuickActions: React.FC<QuickActionsProps> = ({
  email,
  lowPower = false,
}) => {
  const { copied, copy } = useCopyEmail(email)

  return (
    <nav
      aria-label="Quick actions"
      data-testid="quick-actions"
      className="grid grid-cols-2 gap-2"
    >
      <a
        href={STATIC_HOME}
        data-testid="browse-static-btn"
        className={`${QUIET} sm:col-span-2 sm:justify-start`}
      >
        <PanelsTopLeft className="size-4 shrink-0 text-sky-300" />
        <span>
          Browse <span className="hidden sm:inline">the </span>static site
        </span>
      </a>
      <a
        href={RESUME.href}
        download={RESUME.filename}
        data-testid="download-resume-btn"
        className={`${BASE} border-amber-300/50 bg-amber-400 text-zinc-950 hover:bg-amber-300 sm:col-span-2 sm:justify-start`}
      >
        <Download className="size-4 shrink-0" />
        <span>Download resume</span>
      </a>
      <a href={`mailto:${email}`} data-testid="email-me-btn" className={QUIET}>
        <Mail className="size-4 shrink-0 text-amber-300" />
        <span>Email me</span>
      </a>
      <button
        type="button"
        onClick={copy}
        data-testid="copy-email-btn"
        aria-label={copied ? 'Email address copied' : `Copy ${email}`}
        title={email}
        className={QUIET}
      >
        {copied ? (
          <Check className="size-4 shrink-0 text-emerald-300" />
        ) : (
          <Copy className="size-4 shrink-0 text-amber-300" />
        )}
        <span aria-live="polite">{copied ? 'Copied!' : 'Copy email'}</span>
      </button>
      {lowPower && (
        <p
          data-testid="low-power-note"
          className="col-span-2 px-1.5 pb-1 pt-0.5 text-[11px] leading-snug text-zinc-400"
        >
          No graphics acceleration detected, so 3D is running in reduced
          quality. The static site will be smoother.
        </p>
      )}
    </nav>
  )
}
