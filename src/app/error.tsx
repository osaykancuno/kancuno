'use client'
// Something broke while a page was drawn, or a part of it did not arrive (a poor connection, a new version
// of the site published during the visit). Both sites: say it, and offer the way back.
import { useEffect } from 'react'

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="nf" role="alert">
      <h1>The light went out.</h1>
      <p>This page stopped working. Reload it: what you made is kept in this browser.</p>
      <p className="nf__go">
        {/* a full load, not a client step: it also brings the current version of the site */}
        <button type="button" onClick={() => window.location.reload()}>Reload</button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/">Home</a>
      </p>
    </div>
  )
}
