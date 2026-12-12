import { useId } from 'react'
import { DEFAULT_PERSONA, PERSONAS } from '../lib/personas'
import type { NegotiationPersona } from '../types'
import { PersonaAvatar } from './PersonaAvatar'

/**
 * 交渉キャラの選び方(1 対 1 の交渉とライブ競りで共通)。
 * 選ばなくても進めるよう、はじめから「標準」を選んだ状態にして、いちばん大きなボタンで先頭に置く。
 * ほかの 9 種は小さなカードを 1 行に並べ、横にスクロールして選ぶ(400px でも標準のボタンがすぐ押せるように)。
 * ふつうのラジオボタンなので、矢印キーでも選べる。キャラが変えるのは口調だけで、金額には関係しない。
 */
export function PersonaPicker({
  value,
  onChange,
  name,
}: {
  value: NegotiationPersona
  onChange: (persona: NegotiationPersona) => void
  /** ラジオボタンの name。省くと画面ごとに別の名前を作る */
  name?: string
}) {
  const autoName = `persona-${useId().replace(/:/g, '')}`
  const groupName = name ?? autoName
  const main = PERSONAS.find((p) => p.id === DEFAULT_PERSONA) ?? PERSONAS[0]
  const others = PERSONAS.filter((p) => p.id !== main.id)
  const selected = PERSONAS.find((p) => p.id === value) ?? main

  return (
    <div className="persona-pick">
      <label className="persona-pick__main" data-checked={value === main.id ? 'true' : 'false'}>
        <input
          type="radio"
          className="visually-hidden"
          name={groupName}
          value={main.id}
          checked={value === main.id}
          onChange={() => onChange(main.id)}
        />
        <PersonaAvatar persona={main.id} size={44} />
        <span className="persona-pick__main-text">
          <span className="persona-pick__main-label">{main.label}(おまかせ)</span>
          <span className="persona-pick__main-sample">{main.sample}</span>
        </span>
      </label>

      <p className="persona-pick__others-title">ほかのキャラ(口調だけ変わります。横にスクロール)</p>
      <div className="persona-pick__row">
        {others.map((p) => (
          <label key={p.id} className="persona-pick__mini" data-checked={value === p.id ? 'true' : 'false'}>
            <input
              type="radio"
              className="visually-hidden"
              name={groupName}
              value={p.id}
              checked={value === p.id}
              onChange={() => onChange(p.id)}
            />
            <PersonaAvatar persona={p.id} size={40} />
            <span>{p.label}</span>
          </label>
        ))}
      </div>
      {selected.id !== main.id && (
        <p className="persona-pick__sample" aria-live="polite">
          {selected.label}:<span>{selected.sample}</span>
        </p>
      )}
    </div>
  )
}
