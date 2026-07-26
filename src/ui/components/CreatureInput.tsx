import { useState } from 'react'
import { findCreatureNames } from '../../domain/creatures'

interface Props {
  onAdd: (name: string) => void
}

/** A text input with SRD-name autocomplete; Enter or clicking a suggestion adds. */
export function CreatureInput({ onAdd }: Props) {
  const [query, setQuery] = useState('')
  const suggestions = findCreatureNames(query)

  const add = (name: string) => {
    onAdd(name)
    setQuery('')
  }

  return (
    <div className="creature-input">
      <input
        type="text"
        value={query}
        placeholder="Add a creature by name…"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && suggestions.length > 0) add(suggestions[0])
        }}
        aria-label="Add a creature by name"
      />
      {suggestions.length > 0 && (
        <ul className="suggestions" aria-label="Creature suggestions">
          {suggestions.map((name) => (
            <li key={name}>
              <button type="button" onClick={() => add(name)}>
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
