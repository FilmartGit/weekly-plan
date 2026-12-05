import { type CSSProperties, useEffect } from 'react'

const colors = ['var(--primary)', 'var(--ring)', '#e36b86', '#f4b748', '#6da7f0', '#b18be4']

export function Confetti({ onFinish }: { onFinish: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onFinish, 1100)
    return () => window.clearTimeout(timer)
  }, [onFinish])

  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, index) => (
        <span key={index} style={{
          '--confetti-color': colors[index % colors.length],
          '--confetti-x': ((index * 37) % 97 - 48) + 'vw',
          '--confetti-rise': (12 + (index * 17) % 37) + 'vh',
          '--confetti-spin': ((index * 97) % 900 - 450) + 'deg',
          animationDelay: ((index * 13) % 100) + 'ms',
        } as CSSProperties} />
      ))}
    </div>
  )
}
