'use client'

import { useEffect, useState } from 'react'

/**
 * A screen reader's copy of a tool's result, one sentence long.
 *
 * Written 500ms after `text` stops changing, so a slider drag or a run of
 * keystrokes is read out once when it settles. aria-live on the visible total
 * would speak on every frame. Render it unconditionally, above the inputs: a
 * live region has to be in the page before its content changes, or nothing is
 * read. Pass null while there is no result (or only an example) to stay quiet.
 */
export function ResultAnnouncement({ text }: { text: string | null }) {
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setSaid(text), 500)
    return () => clearTimeout(t)
  }, [text])
  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {said}
    </div>
  )
}
