# Nego — frontend

[![CI](https://github.com/panda2345pand-design/hackathon-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/panda2345pand-design/hackathon-frontend/actions/workflows/ci.yml)

**値下げ交渉は、AI 代理人に。その代理人には、成績表がある。**

金額は AI ではなく公開した規則が決めるので、成績表が作れる。

UTTC 10期 ハッカソン(AIコース)の課題「次世代フリマアプリ」のフロントエンド(React)。作者:水谷 風賀。API のリポジトリは [hackathon-backend](https://github.com/panda2345pand-design/hackathon-backend)(FastAPI / Cloud Run)。

## 触ってみる

| 見るもの | URL | ログイン |
|---|---|---|
| 規則の試し台(3 つの数字で、本番と同じ規則を試す) | https://hackathon-frontend-smoky-xi.vercel.app/playground | 不要 |
| AI のしくみ・AI 代理人の成績表 | https://hackathon-frontend-smoky-xi.vercel.app/about-ai | 不要 |
| アプリ(出品・購入・AI 同士の価格交渉) | https://hackathon-frontend-smoky-xi.vercel.app | お試し用アカウントのボタンで入る(登録なし) |
| API の一覧(Swagger UI) | https://hackathon-backend-651327414604.asia-northeast1.run.app/docs | — |

手順は [60 秒で試す](#60-秒で試す)。

## Nego の違い

売り手は最低価格を、買い手は上限を、自分の AI にだけ伝える。2 つの AI が最大 4 往復して合意額を出す。

- **金額を AI に決めさせない。** 合意するか・いくらにするかは、公開した規則(関数 1 つ)が決める。Gemini が書くのはせりふだけ。AI の強さや、せりふのうまさで金額は変わらない。
- **限度が重なれば、必ず合意する。** 買い手の上限が売り手の最低価格以上なら、規則が必ず合意させる。最低価格と上限は、相手の画面に出さない。
- **分け方を測って、アプリの画面に出している。** 金額が AI に依存しないので、Gemini なしで規則を 1 万回ずつ回して数えられる。上限と最低価格のあいだの幅の分け方は、売り手 45:買い手 55(条件を変えると 45〜55%。公平さの目安は 50:50)。最低価格を言い当てられる割合(32〜48%)のような、よくない数字も載せている。
- **同じ規則を、ログインなしで試せる。** 試し台に出品価格・最低価格・上限を入れると、本番と同じ関数が動く。

既存のフリマとの違い:出典に挙げた国内外の 5 つのフリマの公式ヘルプ・公式発表では、値下げ交渉は買い手が自分で金額を出す形か、自動でも売り手側の設定で、買い手側の交渉代理は見当たらない(2026-12 時点。出典は画面の「[AI のしくみ](https://hackathon-frontend-smoky-xi.vercel.app/about-ai)」の「ほかのフリマとの違い」と、`src/components/MarketDifference.tsx`)。

## 画面写真

<table>
  <tr>
    <th>AI 代理人の成績表</th>
    <th>AI 同士の交渉の結果(買い手)</th>
    <th>規則の試し台</th>
  </tr>
  <tr>
    <td valign="top"><img src="docs/images/scorecard.png" width="200" alt="AI 代理人の成績表。限度が重なれば、必ず合意します。5,464 組 / 5,464 組"></td>
    <td valign="top"><img src="docs/images/negotiation_result.png" width="220" alt="AI 同士の交渉の結果。3 往復目と 4 往復目のやりとりのあと、¥3,900 で合意。あなたが入れた上限 ¥4,000 より ¥100 安く買えます"></td>
    <td valign="top"><img src="docs/images/playground.png" width="300" alt="規則の試し台。出品価格 ¥5,000・最低価格 ¥4,000・上限 ¥4,500 を入れると、2 つの AI のやりとりが出る"></td>
  </tr>
</table>

ローカルで動かした画面(2026-12-09)。Gemini をつないでいないので、せりふは定型文。本番ではせりふを Gemini が書く(金額は同じ規則が決める)。

## 技術の要点

- **構成**:ブラウザ → Vercel(Vite + React 19 + TypeScript + React Router + Mantine)→ HTTPS と WebSocket → Cloud Run(FastAPI)→ Cloud SQL(MySQL)。Gemini(Vertex AI)と機械学習モデルは、バックエンドが呼ぶ
- **画面にビジネスロジックを置かない**:ID・購入金額・交渉の成立は、すべてバックエンドが決める。画面は API の値を出すだけ([方針](#方針))
- **WebSocket**:お知らせをその場で出す。届くのは「できた」という合図だけで、中身は API で読み直す。切れたらつなぎ直し、そのあいだは 30 秒ごとに読む(`src/lib/realtime.ts`)
- **テスト**:Vitest + React Testing Library で 325 件(43 ファイル)。バックエンドは pytest 575 件。GitHub Actions が main への push とプルリクエストごとに、lint → 型チェック → テスト → ビルドを実行する(上のバッジ)
- **設計の正本**:API の仕様はバックエンドの [docs/api.md](https://github.com/panda2345pand-design/hackathon-backend/blob/main/docs/api.md)、交渉の規則を測った数字は [docs/negotiation_report.md](https://github.com/panda2345pand-design/hackathon-backend/blob/main/docs/negotiation_report.md)。設計の判断・機械学習の数字・限界は、[バックエンドの README](https://github.com/panda2345pand-design/hackathon-backend#readme) にまとめてある

## 60 秒で試す

登録は要らない。

**ログインなしで(まずここ)**

1. [規則の試し台](https://hackathon-frontend-smoky-xi.vercel.app/playground) を開き、「合意する例」を押す → 2 つの AI のやりとりが 1 往復ずつ出て、合意額と決め方が出る。「不成立になる例」も押す(不成立になるのは、上限が最低価格より低いときだけ)。自分の数字を入れて「試す」でもよい
2. [AI のしくみ](https://hackathon-frontend-smoky-xi.vercel.app/about-ai) を開く → ほかのフリマとの違い(3 つ。出典つき)と、AI 代理人の成績表(限度が重なれば必ず合意・取引しなかった場合と比べて 2 人とも損をしない・限界)が出る

**お試し用アカウントで**(ログイン画面に、共用アカウントで入るボタンが 2 つある)

3. https://hackathon-frontend-smoky-xi.vercel.app を開き、「ログイン」→ **「買い手として試す」** を押す
4. 「AI 交渉可」の印がある商品を開き、「AI に交渉を任せる」を押して上限を入れる → 2 つの AI のやりとりが 1 個ずつ出て、合意額(または不成立)と決め方が出る。合意したら「この金額で購入する」
   - 合意のカードに、得を円で見せる棒が出る(合意額 ── あなたの上限 ── 出品価格。緑の区間が「あなたの得」= 上限 − 合意額。売り手の最低価格は出さない)。緑の区間の幅と上限の印の位置は、本当の比率で描く(見やすさのために広げない。得が小さいと区間は細くなるので、金額を数字でも出す)
   - 「Gemini に渡すもの・渡さないもの」を開くと、せりふを書く Gemini に渡している項目(商品名・各往復の提示額など)と、渡していない項目(売り手の最低価格・買い手の上限)が出る。出品者の交渉の記録と、試し台の結果にも出る。言えるのは「限度額としては渡していない」まで。Gemini は提示額と交渉の進み方を受け取るので、そこから推測されることはある(画面にもそう書いている)
5. 同じ商品ページの「AI の適正価格の目安」に、金額・幅・「この目安になった理由」が出る。「このAIの精度」を開くと誤差(MAE)と決定係数(R²)が出る
6. 「価格交渉する」を押して希望額を入れる → 通りやすさの目安と、出品者に送る文面の下書きが出る(自分で文面を書いて提案する交渉)
7. ログアウトして、ログイン画面で **「売り手として試す」** を押す
8. 「出品する」で、写真を選んで「写真から入力する」、「AI で説明文を書く」、「AI に価格を聞く」を試す(写真から入力したあとは「続けて価格の目安を見る」で続けて出せる)。「AI 交渉の最低価格」を入れると、その商品は AI 同士の交渉ができるようになる。価格を入れると、AI の目安から最低価格の候補が 3 つ(低め/ふつう/高め)出て、押すと入る
9. 商品名に「スーパーコピー」などを入れて出品すると、理由つきで止められる(入力した内容は消えない)

お試し用アカウントはほかの人も同じものを使うので、商品が売り切れていたり、見覚えのない交渉が届いていたりすることがある。

## できること

AI が売り手と買い手のあいだに立つ。

- 出品するとき:AI が説明文を書き、機械学習モデルが適正価格の目安を出し、出品できない物は止める
- 買うとき:**AI 同士の価格交渉**。買い手は「出せる上限」、売り手は「最低価格」を自分の AI にだけ伝え、2 つの AI が最大 4 往復で金額を決める(合意と金額は数字の規則、せりふだけ Gemini)。結果には、買い手の得を円で見せる棒と、Gemini に渡すもの・渡さないものの一覧を出す(一覧の項目名は、バックエンドがプロンプトを作る所から返す。画面には決め打ちで書かない)。自分で文面を書いて提案する交渉もできる
- 写真:出品するときに写真を選ぶと、ブラウザで小さくしてから送り、AI が写真から商品名などを入力する
- お知らせ:交渉が届いた・売れた・AI が代わりに合意した、をヘッダーのベルに出す(AI ではない)。サーバーと WebSocket でつなぎ、できた時にすぐ出す。出品者が商品ページを開いたままでも、AI が合意した結果がその場で出る。つながらないあいだは 30 秒ごとに読みにいく
- 商品ページ:適正価格の目安とその理由、AI がまとめた「似ている商品」を出す

## 画面

| パス | 画面 | 内容 |
|---|---|---|
| `/` | ホーム | はじめての方への案内、検索、カテゴリ、「AI ジャンル」のチップ、商品の一覧 |
| `/items/:id` | 商品ページ | 商品、AI の適正価格の目安と理由、購入、AI 同士の交渉、価格交渉、似ている商品。出品者には届いた交渉(承諾・見送り)、最低価格の変更、AI が代わりに交渉した記録 |
| `/sell` | 出品 | 出品フォーム。写真の選択と写真からの入力、AI の説明文と価格、AI 交渉の最低価格(AI の目安から出した候補 3 つ:低め/ふつう/高め。どれも出品価格以下)、出品できない物の理由の表示 |
| `/me` | マイページ | 出品した商品/購入した商品/出した価格交渉 |
| `/about-ai` | AI のしくみ | どの機能でどの AI が何をしているか、ほかのフリマとの違い、AI 代理人の成績表、正直に表示すること |
| `/playground` | 規則の試し台 | 出品価格・最低価格・上限を入れて、本番と同じ規則で 2 つの AI を交渉させる。ログインなしで開ける |
| `/login` | ログイン | ログイン・新規登録・お試し用アカウント |

`/sell` と `/me` はログインが必要。

## 動かし方

```bash
npm install
cp .env.example .env   # 必要なら中身を直す
npm run dev            # http://localhost:5173
```

バックエンドを `http://localhost:8000` で動かしておく(バックエンドの README の「動かし方」)。

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run build` | 型チェック(`tsc -b`)+ 本番ビルド(`dist/`) |
| `npm run lint` | oxlint |
| `npm run typecheck` | 型チェックだけ(`tsc -b`) |
| `npm test` | Vitest + React Testing Library(1 回だけ実行) |
| `npm run preview` | ビルド結果の確認 |

## 環境変数

| 名前 | 既定 | 内容 |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | バックエンドの URL。Vercel では Cloud Run の URL |
| `VITE_AUTH_MODE` | `dev` | 認証モード。`dev` か `firebase`。バックエンドの `AUTH_MODE` とそろえる |
| `VITE_FIREBASE_API_KEY` ほか 5 つ | (空) | `firebase` モードのときだけ必要。`AUTH_DOMAIN` / `PROJECT_ID` / `STORAGE_BUCKET` / `MESSAGING_SENDER_ID` / `APP_ID` |
| `VITE_DEMO_BUYER_EMAIL` / `VITE_DEMO_SELLER_EMAIL` / `VITE_DEMO_PASSWORD` | (空) | お試し用アカウント。3 つそろっているときだけ、ログイン画面にボタンを出す |
| `VITE_AUCTION_MEMBER_MODE` | `false` | `true` のときだけ、ライブ競りの「本番購入モード」(落札額で購入へ進む)を選べる。既定は体験モードだけ。バックエンドの `AUCTION_MEMBER_MODE` とそろえる |
| `VITE_BUNDLE_APPRAISAL` | `false` | `true` のときだけ、出品画面に「写真 1 枚でまとめて査定」の入口を出す。本物の写真と Gemini での確認が通るまでは出さない |

- `.env` は git に入れない(`.gitignore` 済み)。項目の一覧は `.env.example`。
- `.env.production` だけは git に入れている。本番ビルド用の値で、どれもブラウザに配られる前提のもの(お試し用アカウントは、だれでも使える共用アカウント)。

## 認証の 2 つのモード

### `dev`(既定。ローカルとテスト用)
- ログイン画面で表示名だけを入れる。名前から uid を作り(半角英数字はそのまま、日本語などは文字コードに置きかえて ASCII にする)、API には `Authorization: Bearer dev:<uid>` を送る
- ログインしたら `POST /auth/register {name}` を呼ぶ。ログイン情報は localStorage に保存する
- 同じ名前を入れると同じユーザーになる(パスワードなし。本番では使わない)

### `firebase`(本番)
- Firebase Authentication のメール+パスワード(新規登録・ログイン・ログアウト)
- API には `await user.getIdToken()` の ID トークンを送る。バックエンドがこのトークンを署名検証する
- 新規登録のときに表示名を聞き、`POST /auth/register {name}` を呼ぶ。2 回目からは `GET /me` で読み、未登録(404)なら登録する
- Firebase の SDK は、このモードのときだけ読み込む(別チャンク)
- お試し用アカウントのボタンは、このモードのときだけ出る

## フォルダ構成

```
src/
├── main.tsx            入口(Mantine・ルーター・認証の Provider)
├── App.tsx             ルートの一覧
├── config.ts           環境変数の読み取り
├── theme.ts            Mantine のテーマ(メインカラーは 1 色)
├── types.ts            API の型(docs/api.md に対応)
├── api/
│   ├── client.ts       fetch の薄いラッパー(トークン付与、エラーを ApiError に)
│   └── index.ts        エンドポイントごとの型つき関数
├── auth/
│   ├── context.ts      AuthContext と useAuth
│   ├── AuthProvider.tsx  2 つのモードをまとめる
│   ├── devAuth.ts      dev モード(uid の作り方、localStorage)
│   ├── firebaseAuth.ts firebase モード(動的に読み込む)
│   ├── authErrors.ts   Firebase のエラーを日本語に
│   └── RequireAuth.tsx ログインが必要なページの入口
├── pages/
│   ├── HomePage.tsx        /            検索・カテゴリ・AI ジャンル・商品の一覧
│   ├── ItemDetailPage.tsx  /items/:id   商品・適正価格の目安・購入・価格交渉・届いた交渉
│   ├── SellPage.tsx        /sell        出品フォーム(AI の説明文・価格、出品禁止の表示)
│   ├── MyPage.tsx          /me          出品した商品 / 購入した商品 / 出した価格交渉
│   ├── AboutAiPage.tsx     /about-ai    AI のしくみ
│   ├── PlaygroundPage.tsx  /playground  規則の試し台(ログインなし)
│   ├── LoginPage.tsx       /login
│   └── NotFoundPage.tsx
├── components/         ItemCard, ItemImage(写真なしのときの面), PriceEstimatePanel,
│                       AutoNegotiateModal(AI 同士の交渉), NegotiationTranscript(やりとりの吹き出し),
│                       BuyerGainBar(買い手の得の棒), NegotiationAiInputs(Gemini に渡すもの・渡さないもの),
│                       SellerNegotiationPanel(最低価格と交渉の記録), ImagePicker(写真), NotificationBell(お知らせ),
│                       OnboardingCard(はじめての方へ), NegotiateModal, PurchaseModal, OffersPanel, AiSourceBadge, AppLayout など
├── lib/                format(金額・日付), labels(カテゴリ・状態の日本語名), errors(通知), useApi(読み込みフック),
│                       image(写真を小さくする), negotiation(上限の初期値), motion(動きを減らす設定),
│                       realtime(WebSocket:つなぐ・認証・切れたらつなぎ直す・合図を部品に渡す)
└── test/               テストの共通準備
```

## 方針

- **ビジネスロジックはフロントに置かない。** ID・購入金額・交渉の成立はすべてバックエンドが決める。画面は API の値を出すだけ
- **AI の出どころを正直に出す。** 応答の `source` が `fallback` のときは「AI 未接続(定型文)」、価格モデルが `available=false` のときは「未接続」と表示する
- **写真が無い・読み込めないときは、カテゴリごとに決まった色とアイコンの面を出す**(`src/components/ItemImage.tsx`)。見本データの AI が作った画像(`image_ai_generated`)には、「AI 画像」「実物の写真ではありません」と表示する
- **写真は送る前にブラウザで小さくする。** 長い辺 1280px・JPEG にしてから送る(`src/lib/image.ts`)。サーバーの上限(2MB)に収まり、撮影場所などの情報も落ちる
- **あとから足した API の項目は「無いかもしれない」として扱う。** `auto_negotiation` などが無い古い応答でも、今までどおり表示する(テストで確かめている)
- **動きを減らす設定(prefers-reduced-motion)の人には、AI 同士のやりとりを最初から全部見せる。** 「すべて表示」でいつでも飛ばせる
- エラーは API の `detail.message` をそのまま通知に出す。読み込み中はスケルトン、0 件のときは次の行動つきの空状態を出す
- スマホ幅(390px)を先に作り、PC 幅に広げる
- **カテゴリと状態は表示だけ日本語にする。** 元データ(米国メルカリ)は英語なので、`src/lib/labels.ts` の対応表で `Women` →「レディース」、`Like new` →「未使用に近い」と見せる。API に送る値と URL の絞り込み条件は英語のまま。対応表に無い値はそのまま出す。AI ジャンルは API の `label_ja` があればそれを、無ければ `label` を出す。商品名・説明文・ブランドは出品データそのものなので訳さない
- **トークンは使い回さない。** Firebase の ID トークンは 1 時間で切れるので、API を呼ぶたびに SDK の `getIdToken()` から取り直す(期限が近ければ SDK が自動で更新する)。`src/auth/firebaseToken.test.ts` で確かめている
- **WebSocket は「速くする」ためだけに使い、頼りきらない。** WebSocket で届くのは「お知らせができた」という合図だけで、中身は今までの API で読み直す。切れたら 1 秒後からつなぎ直し(本番は 1 本の接続が最長 5 分で切れる)、つながらないあいだはベルが 30 秒ごとに読みにいく。切れているあいだの合図は届かないので、つなぎ直した時に、開いている商品ページも読み直す(切れているあいだに売れた商品が、古い表示のまま残らない)。トークンは URL に入れず、つながってから最初のメッセージで送る。タブが隠れているあいだは切る(`src/lib/realtime.ts`)
- **日付は日本時間で表示する。** サーバーの日時は UTC なので、画面で日本時間に直す(`src/lib/format.ts`)

## 最初に読み込む JS を減らした

- ホーム以外のページは、開いたときにはじめて読み込む(`src/App.tsx` の `React.lazy`)。Firebase の SDK も別のファイルに分けている
- 最初に読み込む JS は 672.55 kB → 約 469 kB(gzip 208.78 kB → 約 146 kB)
- ページの JS を読み込んでいるあいだは、ヘッダーを出したまま「ページを読み込んでいます」を表示する

## テストと CI

- Vitest + React Testing Library で 325 件(43 ファイル)。API クライアント、Firebase トークンの取り直し、金額と日付の表示、日本語ラベル、ホーム、ログイン画面(お試し用アカウントのボタンを含む)、出品(最低価格とその候補・写真・写真からの入力)、マイページ、購入の確認、価格交渉のモーダル、AI 同士の交渉(合意・不成立・エラーコード・購入への引き継ぎ・本人の側の得だけを出す・得の棒・Gemini に渡すものの一覧)、成績表、ほかのフリマとの違い、規則の試し台(トップからの自動再生を含む)、歩み寄りメーター(途中で結果を先に見せない・差が 0・不成立)、商品ページ(買い手・出品者・古い応答)、お知らせのベル、WebSocket(最初のメッセージで認証・つなぎ直し・合図で読み直す・切れているあいだの出来事をつなぎ直した後に出す。通信はテスト用の WebSocket に差しかえる)、はじめての方への案内、トップのヒーロー、AI 専属店員(推しトーク・質問・エラー)、AI 交渉のキャラ選び・進め方、AI ライブ競り(開催・スマホ参加・100 円刻みの上限・会場の大画面・QR コード・締切から結果までの表示・時間切れ・つながりにくいときの知らせ・落札額の決まり方の言い分け・AI の練習相手の印・戦略の選択・結果のあとの「もし上限を別の額にしていたら」を本人の画面にだけ出す)、出品画面の AI インタビュー(質問・品の種類の例・深掘りの質問 2 つ・待つ間の経過表示・18 秒の打ち切り・音声入力の説明・根拠の答えが光る・承認で説明欄の末尾に足す・取り消し)、写真を選ぶだけの自動入力と価格の目安(古い写真の結果を使わない)、写真でまとめて査定(セット価格の規則を BE に聞く・米国のデータの注意)
- 新しい API(AI 同士の交渉・写真・お知らせ)は、バックエンドの `docs/api.md` の取り決めどおりの応答を返す fetch の差しかえでテストしている
- GitHub Actions(`.github/workflows/ci.yml`)が、main への push とプルリクエストごとに `npm run lint` → `npm run typecheck` → `npm test` → `npm run build` を実行する。結果はこのページの先頭のバッジ

## 正直な限界

- 元のデータセットに商品の写真は無い。見本の商品の画像は AI が作ったイメージで、画面にそう表示している。画像が無い商品にはカテゴリごとのアイコンを出している
- AI 同士の交渉の金額は、単純な規則で決まる(どちらの AI も、限度に達していない限り毎往復かならず歩み寄るが、相手の出方を読むような交渉はしない。合意のほとんどは最後の往復で、その金額は規則が決める)
- 価格の目安は米国メルカリのデータを 1 USD = 150 円の固定で換算したもので、日本の相場とは合わない
- 商品名とブランドは元データの英語のまま(日本語にしているのはカテゴリ・状態・AI ジャンルの表示だけ)
- 決済は無い。「購入を確定する」は注文の記録を作るだけ
- お知らせがすぐ出るのは、WebSocket がつながっているあいだだけ。つながらない回線・サーバーの同時接続の上限(50 本)を超えたとき・タブが隠れているあいだは、今までどおり最長 30 秒おくれる
- 機械学習の精度や交渉の規則の限界は、バックエンドの README の「正直な限界」に書いてある

## AI の使い方

- このリポジトリのコードの多くは、AI のコーディングアシスタント(Claude Code)を使って書いた。作るものと方針は作者が決めて指示した
- AI と書いたコミットには、コミットメッセージに `Co-Authored-By` を残している

## デプロイ(Vercel)

1. https://vercel.com/new で GitHub の `hackathon-frontend` を選ぶ(Framework: Vite)
2. Environment Variables に `VITE_API_URL`(Cloud Run の URL)、`VITE_AUTH_MODE=firebase`、`VITE_FIREBASE_*` を入れる
3. main に push すると自動デプロイ(`vercel.json` で全パスを `index.html` に書きかえ、SPA のルートを直接開けるようにしている)
