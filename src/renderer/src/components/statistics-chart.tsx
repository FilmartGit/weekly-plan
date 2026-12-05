import { useState } from 'react'

const colors = ['#a88af8', '#bce85c', '#54d3e9', '#ff9e79', '#ee90bd', '#77dcb3', '#eece6b', '#94afff']
type Slice = { id: string; name: string; count: number }

export function StatisticsChart({ slices, selected, onSelect }: {
  slices: Slice[]
  selected: string
  onSelect: (id: string) => void
}) {
  const [hover, setHover] = useState('')
  const total = slices.reduce((sum, slice) => sum + slice.count, 0)
  const active = slices.find((slice) => slice.id === (hover || selected))
  let offset = 0

  return (
    <section className="statistics-chart" aria-labelledby="statistics-tags">
      <h3 id="statistics-tags">Задачи по тегам</h3>
      {total === 0 ? <p className="statistics-empty">За этот период нет завершённых задач по выбранным фильтрам.</p> : <>
        <div className="statistics-chart-layout">
          <ul className="statistics-legend" aria-label="Теги на диаграмме">
            {slices.map((slice, index) => (
              <li key={slice.id}>
                <button type="button" aria-pressed={selected === slice.id} onClick={() => onSelect(slice.id)}
                  onMouseEnter={() => setHover(slice.id)} onMouseLeave={() => setHover('')}
                  onFocus={() => setHover(slice.id)} onBlur={() => setHover('')}>
                  <span className="statistics-swatch" style={{ backgroundColor: colors[index % colors.length] }} />
                  <span>{slice.name}</span><strong>{Math.round(slice.count / total * 100)}%</strong>
                </button>
              </li>
            ))}
          </ul>
          <svg className="statistics-ring" viewBox="0 0 220 220" aria-label="Кольцевая диаграмма назначений тегов">
            <circle cx="110" cy="110" r="82" fill="none" stroke="var(--border)" strokeWidth="36" />
            {slices.map((slice, index) => {
              const size = slice.count / total * 100
              const gap = slices.length > 1 ? Math.min(1.4, size / 3) : 0
              const start = offset + gap / 2
              offset += size
              const label = slice.name + ': ' + slice.count + ' (' + Math.round(size) + '%)'
              return (
                <circle key={slice.id} role="button" tabIndex={0} aria-label={label} aria-pressed={selected === slice.id}
                  className="statistics-segment" data-dim={active && active.id !== slice.id ? true : undefined}
                  onMouseEnter={() => setHover(slice.id)} onMouseLeave={() => setHover('')}
                  onFocus={() => setHover(slice.id)} onBlur={() => setHover('')}
                  onClick={() => onSelect(slice.id)} onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onSelect(slice.id)
                    }
                  }}
                  cx="110" cy="110" r="82" fill="none" stroke={colors[index % colors.length]} strokeWidth="36"
                  pathLength="100" strokeDasharray={size - gap + ' ' + (100 - size + gap)}
                  strokeDashoffset={-start} transform="rotate(-90 110 110)">
                  <title>{label}</title>
                </circle>
              )
            })}
            <text x="110" y="111" textAnchor="middle" className="statistics-ring-count">{active?.count ?? total}</text>
            <text x="110" y="132" textAnchor="middle" className="statistics-ring-caption">
              {active ? Math.round(active.count / total * 100) + '% назначений' : 'назначений'}
            </text>
          </svg>
        </div>
        <p className="statistics-note">Задача с несколькими тегами учитывается в каждом сегменте. Счётчик задач считает её один раз.</p>
      </>}
    </section>
  )
}
