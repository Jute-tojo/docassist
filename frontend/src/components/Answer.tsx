import { Fragment, type ReactNode } from 'react'

// Renders the light markdown an LLM answer may contain (paragraphs, lists, **bold**, *italic*, `code`)
// and turns [1] citations into clickable footnote markers. No HTML injection: everything is React nodes.

type Props = {
  text: string
  onCite?: (n: number) => void
  activeCite?: number | null
  maxCite?: number
}

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[\d+\](?:\[\d+\])*)/g

function renderInline(text: string, props: Props, keyBase: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const key = `${keyBase}-${i}`
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={key}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={key}>{part.slice(1, -1)}</code>
    if (/^\[\d+\]/.test(part)) {
      const numbers = [...part.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]))
      return (
        <span key={key} className="cites">
          {numbers.map((n) =>
            props.maxCite !== undefined && n > props.maxCite ? null : (
              <button
                key={n}
                type="button"
                className={`cite ${props.activeCite === n ? 'is-active' : ''}`}
                onClick={() => props.onCite?.(n)}
                aria-label={`Voir la source ${n}`}
              >
                {n}
              </button>
            ),
          )}
        </span>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>
    return <Fragment key={key}>{part}</Fragment>
  })
}

export function Answer(props: Props) {
  const blocks = props.text.trim().split(/\n{2,}/)
  return (
    <div className="answer">
      {blocks.map((block, b) => {
        const lines = block.split('\n')
        const isBullet = lines.every((l) => /^\s*[-*•]\s+/.test(l))
        const isNumbered = lines.every((l) => /^\s*\d+[.)]\s+/.test(l))
        if (isBullet || isNumbered) {
          const items = lines.map((l, i) => (
            <li key={i}>{renderInline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''), props, `${b}-${i}`)}</li>
          ))
          return isNumbered ? <ol key={b}>{items}</ol> : <ul key={b}>{items}</ul>
        }
        return (
          <p key={b}>
            {lines.map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {renderInline(line.replace(/^#+\s*/, ''), props, `${b}-${i}`)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}
