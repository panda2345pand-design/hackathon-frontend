import type { NegotiationPersona } from '../types'

export interface PersonaInfo {
  id: NegotiationPersona
  /** 画面に出す名前(バックエンドの契約と同じ) */
  label: string
  /** 口調の見本(選ぶときに雰囲気が分かるように) */
  sample: string
}

/** 買い手 AI のキャラ。変わるのはせりふの口調だけで、金額はどれを選んでも同じ規則で決まる */
export const PERSONAS: readonly PersonaInfo[] = [
  { id: 'standard', label: '標準', sample: 'ていねいに、ふつうに交渉します' },
  { id: 'osaka', label: '大阪のおばちゃん', sample: '「もう一声まけて〜」' },
  { id: 'butler', label: 'ていねいな執事', sample: '「ご予算の範囲にて、失礼いたします」' },
  { id: 'direct', label: '熱血マニア', sample: '「これずっと探してたんです！」' },
  { id: 'kyoto', label: '京都のはんなり女将', sample: '「ええお品どすなぁ。お気持ちだけ、おまけしとくれやす」' },
  { id: 'edokko', label: '江戸っ子の大将', sample: '「てやんでぇ、気持ちよくまけてくんな！」' },
  { id: 'samurai', label: '義理堅い武士', sample: '「拙者、この値にてお願い申す」' },
  { id: 'gyaru', label: '元気なギャル', sample: '「これマジかわいい〜！ちょっとだけまけて？」' },
  { id: 'analyst', label: '冷静なアナリスト', sample: '「相場から見て、この価格が妥当と考えます」' },
  { id: 'neko', label: 'のんびり猫', sample: '「にゃあ。もうちょっと安いと、うれしいにゃ」' },
]

export const DEFAULT_PERSONA: NegotiationPersona = 'standard'

/** 知らない ID(古い・新しいバックエンド)が来ても落ちないよう、標準に寄せる */
export function personaInfo(id: string | null | undefined): PersonaInfo {
  return PERSONAS.find((p) => p.id === id) ?? PERSONAS[0]
}

export function isPersona(value: string): value is NegotiationPersona {
  return PERSONAS.some((p) => p.id === value)
}
