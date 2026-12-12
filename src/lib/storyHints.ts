// AI インタビューで、品の種類(受験の参考書・服・家電など)に合わせて出す「例」の表。
// 種類の決め方は backend の app/services/ai_story.py の item_kind と同じ(商品名の言葉を先に見て、無ければカテゴリ)。
// 例は書き方の見本だけ。AI に渡す答えには入らない(placeholder は値ではない)。

export type ItemKind = 'exam' | 'books' | 'clothes' | 'electronics' | 'hobby' | 'sports' | 'other'

const KIND_TITLE_WORDS: [ItemKind, string[]][] = [
  [
    'exam',
    ['参考書', '問題集', '赤本', '青本', '過去問', '単語帳', '受験', '教科書', '英検', 'toeic', 'toefl', '共通テスト',
      'センター試験', '資格', 'テキスト', 'チャート', 'ターゲット'],
  ],
  [
    'clothes',
    ['服', 'シャツ', 'ジャケット', 'コート', 'パーカー', 'ニット', 'セーター', 'スカート', 'ワンピース', 'パンツ', 'デニム',
      'ジーンズ', 'スニーカー', 'ブーツ', '靴', 'バッグ', '帽子', 'キャップ'],
  ],
  [
    'electronics',
    ['イヤホン', 'ヘッドホン', 'スピーカー', 'カメラ', 'レンズ', 'スマホ', 'iphone', 'ipad', 'パソコン', 'pc', 'ノート pc',
      'switch', 'ゲーム機', 'プレステ', 'ps5', 'ps4', 'ドライヤー', '掃除機', '電子レンジ', '炊飯器', 'キーボード', 'マウス'],
  ],
]

const KIND_CATEGORIES: Record<string, ItemKind> = {
  Books: 'books',
  Women: 'clothes',
  Men: 'clothes',
  Kids: 'clothes',
  Electronics: 'electronics',
  'Toys & Collectibles': 'hobby',
  'Vintage & collectibles': 'hobby',
  'Sports & outdoors': 'sports',
}

/** 品の種類。商品名の言葉(NFKC・小文字)を先に見て、無ければカテゴリ */
export function itemKind(title: string, category: string | null | undefined): ItemKind {
  const t = title.normalize('NFKC').toLowerCase()
  for (const [kind, words] of KIND_TITLE_WORDS) {
    if (words.some((w) => t.includes(w))) return kind
  }
  return KIND_CATEGORIES[(category ?? '').trim()] ?? 'other'
}

export interface StoryHint {
  /** 画面に出す種類の名前 */
  name: string
  /** この種類で深掘りするとよいこと(画面の上に出す) */
  ask: string
  /** 決まった 4 問の欄の例(placeholder) */
  examples: { why: string; use: string; weak: string; pass: string }
}

export const STORY_HINTS: Record<ItemKind, StoryHint> = {
  exam: {
    name: '受験の参考書・問題集',
    ask: 'どの単元で点が伸びた? 書き込みや付箋は?',
    examples: {
      why: '例:高2の春、塾の先生にすすめられて買った',
      use: '例:毎晩1時間、例題を解いた。模試で数学が伸びた',
      weak: '例:鉛筆の書き込みが数ページある',
      pass: '例:合格したので、これから受験する人に',
    },
  },
  books: {
    name: '本',
    ask: 'どの場面が心に残った? 書き込みや折り目は?',
    examples: {
      why: '例:好きな作家の新刊だったので発売日に買った',
      use: '例:通学の電車で読んだ。最後の章が好き',
      weak: '例:カバーの端が少し破れている',
      pass: '例:読み終えたので、次の人に読んでほしい',
    },
  },
  clothes: {
    name: '服・ファッション',
    ask: 'どんな場面で着た? サイズ感・着心地は?',
    examples: {
      why: '例:大学1年の冬、寒くて急いで買った',
      use: '例:通学で毎日着た。軽くて暖かい',
      weak: '例:袖口が少し黒ずんでいる',
      pass: '例:サイズが合わなくなったので',
    },
  },
  electronics: {
    name: '家電・ガジェット',
    ask: '何に使った? 便利だった機能や、使って気づいた癖は?',
    examples: {
      why: '例:一人暮らしを始めるときに買った',
      use: '例:毎朝使った。音が静かでよかった',
      weak: '例:電池の減りが少し早い',
      pass: '例:新しいものに買い替えたので',
    },
  },
  hobby: {
    name: 'おもちゃ・コレクション',
    ask: '集めたきっかけや思い出の場面は? どう飾った・しまっていた?',
    examples: {
      why: '例:小学生のころ弟と集めた',
      use: '例:友達と対戦して遊んだ',
      weak: '例:箱に少しへこみがある',
      pass: '例:部屋を片付けるので',
    },
  },
  sports: {
    name: 'スポーツ用品',
    ask: 'どんな練習や大会で使った? 使い心地は?',
    examples: {
      why: '例:高校の部活で使うために買った',
      use: '例:3年間、練習と大会で使った',
      weak: '例:グリップがすり減っている',
      pass: '例:部活を引退したので',
    },
  },
  other: {
    name: 'この品',
    ask: 'どんな場面で使った? 気に入っていた所は?',
    examples: {
      why: '例:引っ越しのときに買った',
      use: '例:毎日使った。色が気に入っていた',
      weak: '例:角に小さな傷がある',
      pass: '例:使わなくなったので',
    },
  },
}
