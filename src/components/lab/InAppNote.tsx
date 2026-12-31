'use client'
// The browsers inside X, Instagram, Facebook and the like often ignore a download without a word: a visitor would
// lose what they made. On the pages of the tools they are told before starting, with a way out.
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { LAB_TOOLS } from '@/lib/lab/tools'

const APPS = /Instagram|FBAN|FBAV|FB_IAB|Twitter|TikTok|musical_ly|Bytedance|Snapchat|Pinterest|LinkedInApp|WhatsApp|Telegram|MicroMessenger|Line\/|; wv\)/i
export const inApp = (ua: string) => APPS.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua))

export default function InAppNote() {
  const path = (usePathname() || '').replace(/^\/klab(?=\/|$)/, '')
  const [show, setShow] = useState(false)
  const [android, setAndroid] = useState(false)
  const [said, setSaid] = useState('')
  useEffect(() => { setShow(inApp(navigator.userAgent)); setAndroid(/Android/.test(navigator.userAgent)) }, [])
  if (!show || !LAB_TOOLS.some(t => t.href === path)) return null
  // read when pressed: a mask or an Ekho keeps itself in the address, and must arrive there with the visitor
  const url = () => `https://k1n0.art${path}${window.location.search}`
  const intent = () => `intent://${url().slice(8)}#Intent;scheme=https;S.browser_fallback_url=${encodeURIComponent(url())};end`
  const copy = async () => {
    try { await navigator.clipboard.writeText(url()); setSaid('Link copied.') } catch { setSaid(url()) }
  }
  return (
    <aside className="lab-inapp" aria-label="About this browser">
      <p>You are in the browser of an app: it may not save files. To keep what you make, open this page in {android ? 'Chrome' : 'Safari or Chrome'}.</p>
      <div className="lab-inapp__do">
        {android && <a className="lab-btn lab-btn--sm lab-btn--primary" href={intent()} onClick={e => { e.currentTarget.href = intent() }}>Open in Chrome</a>}
        <button type="button" className="lab-btn lab-btn--sm" onClick={copy}>Copy the link</button>
        <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setShow(false)}>Stay here</button>
        <span role="status">{said}</span>
      </div>
    </aside>
  )
}
