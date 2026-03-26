'use client'
import { useState, useMemo } from 'react'
import { createBrowserSupabase } from '@/lib/supabase/client'

export default function LoginPage() {
  const [email,   setEmail]   = useState('')
  const [sent,    setSent]    = useState(false)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')

  const supabase = useMemo(() => createBrowserSupabase(), [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    if (!supabase) {
      setError('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.')
      return
    }
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      setSent(true)
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: '#07070a',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Outfit', sans-serif",
      padding: '24px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '380px',
        animation: 'fadeUp 0.4s ease',
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <div style={{
            width: 52, height: 52, borderRadius: '16px',
            background: 'linear-gradient(135deg, #F59E0B, #D97706)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '24px', margin: '0 auto 16px',
            boxShadow: '0 0 40px rgba(245,158,11,0.25)',
          }}>♟</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#f1f5f9', letterSpacing: '-0.03em' }}>
            Agent<span style={{ color: '#F59E0B' }}>OS</span>
          </div>
          <div style={{ fontSize: '13px', color: '#334155', marginTop: '6px' }}>
            Your private AI team
          </div>
        </div>

        {!sent ? (
          <form onSubmit={handleLogin}>
            {!supabase && (
              <div style={{ fontSize: '12px', color: '#fbbf24', marginBottom: '14px', padding: '10px 12px', background: 'rgba(245,158,11,0.1)', borderRadius: '10px', border: '1px solid rgba(245,158,11,0.25)', lineHeight: 1.6 }}>
                Missing Supabase env on this deployment. Add <code style={{ fontSize: '11px' }}>NEXT_PUBLIC_SUPABASE_URL</code> and <code style={{ fontSize: '11px' }}>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Vercel → Settings → Environment Variables, then redeploy.
              </div>
            )}
            <div style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '14px',
              padding: '28px 24px',
            }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', letterSpacing: '0.08em', marginBottom: '10px' }}>
                EMAIL
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                autoFocus
                style={{
                  width: '100%', background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '10px', padding: '12px 14px',
                  color: '#f1f5f9', fontSize: '15px', fontFamily: 'inherit',
                  outline: 'none', transition: 'border-color 0.2s',
                  marginBottom: '16px',
                }}
                onFocus={e => e.target.style.borderColor = 'rgba(245,158,11,0.4)'}
                onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
              />
              {error && (
                <div style={{ fontSize: '12px', color: '#ef4444', marginBottom: '14px', padding: '8px 12px', background: 'rgba(239,68,68,0.08)', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.2)' }}>
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading || !email.trim() || !supabase}
                style={{
                  width: '100%', padding: '12px',
                  background: email.trim() && !loading && supabase
                    ? 'linear-gradient(135deg, #F59E0B, #D97706)'
                    : 'rgba(255,255,255,0.06)',
                  border: 'none', borderRadius: '10px',
                  color: email.trim() && !loading && supabase ? '#000' : '#334155',
                  fontSize: '14px', fontWeight: 700, fontFamily: 'inherit',
                  cursor: email.trim() && !loading && supabase ? 'pointer' : 'default',
                  transition: 'all 0.2s',
                }}
              >
                {loading ? 'Sending…' : 'Send magic link'}
              </button>
            </div>
            <div style={{ fontSize: '12px', color: '#1e293b', textAlign: 'center', marginTop: '16px', lineHeight: 1.7 }}>
              No password needed. We'll email you a sign-in link.
            </div>
          </form>
        ) : (
          <div style={{
            background: 'rgba(52,211,153,0.06)',
            border: '1px solid rgba(52,211,153,0.2)',
            borderRadius: '14px', padding: '32px 24px', textAlign: 'center',
          }}>
            <div style={{ fontSize: '32px', marginBottom: '14px' }}>📬</div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#f1f5f9', marginBottom: '8px' }}>Check your email</div>
            <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.7 }}>
              We sent a sign-in link to<br />
              <span style={{ color: '#34D399', fontWeight: 600 }}>{email}</span>
            </div>
            <button
              onClick={() => setSent(false)}
              style={{ marginTop: '20px', fontSize: '12px', color: '#334155', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
            >
              Use a different email
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
