import type { NegotiationPersona } from '../types'

export interface PersonaInfo {
  id: NegotiationPersona
  /** 画面に出す名前(バックエンドの契約と同じ) */
  label: string
  emoji: string
  /** 口調の見本(選ぶときに雰囲気が分かるように) */
  sample: string
}

/** 買い手 AI のキャラ。変わるのはせりふの口調だけで、金額はどれを選んでも同じ規則で決まる */
export const PERSONAS: readonly PersonaInfo[] = [
  { id: 'standard', label: '標準', emoji: '🙂', sample: 'ていねいに、ふつうに交渉します' },
  { id: 'osaka', label: '大阪のおばちゃん', emoji: '🐯', sample: '「もう一声まけて〜」' },
  { id: 'butler', label: 'ていねいな執事', emoji: '🎩', sample: '「ご予算の範囲にて、失礼いたします」' },
  { id: 'direct', label: '熱血マニア', emoji: '🔥', sample: '「これずっと探してたんです！」' },
]

export const DEFAULT_PERSONA: NegotiationPersona = 'standard'

/** 知らない ID(古い・新しいバックエンド)が来ても落ちないよう、標準に寄せる */
export function personaInfo(id: string | null | undefined): PersonaInfo {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0]
}

export function isPersona(value: string): value is NegotiationPersona {
  return PERSONAS.some((p) => p.id === value)
}
