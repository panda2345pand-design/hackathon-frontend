import { Center, Loader } from '@mantine/core'
import { type ReactNode, Suspense, lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth'
import { AppLayout } from './components/AppLayout'
import { HomePage } from './pages/HomePage'
import './styles/live-auction.css'

// ホーム以外のページは、開いたときにはじめて読み込む(最初の表示に要る JS を減らすため)。
// ホームは入口なので、最初のファイルに入れたままにする。
const AboutAiPage = lazy(() => import('./pages/AboutAiPage').then((m) => ({ default: m.AboutAiPage })))
const ItemDetailPage = lazy(() => import('./pages/ItemDetailPage').then((m) => ({ default: m.ItemDetailPage })))
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })))
const MyPage = lazy(() => import('./pages/MyPage').then((m) => ({ default: m.MyPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))
const PlaygroundPage = lazy(() => import('./pages/PlaygroundPage').then((m) => ({ default: m.PlaygroundPage })))
const LiveAuctionCreatePage = lazy(() =>
  import('./pages/LiveAuctionCreatePage').then((m) => ({ default: m.LiveAuctionCreatePage })),
)
const LiveAuctionJoinPage = lazy(() => import('./pages/LiveAuctionJoinPage').then((m) => ({ default: m.LiveAuctionJoinPage })))
const LiveAuctionScreenPage = lazy(() =>
  import('./pages/LiveAuctionScreenPage').then((m) => ({ default: m.LiveAuctionScreenPage })),
)
const GenrePage = lazy(() => import('./features/genres/GenrePages').then((m) => ({ default: m.GenrePage })))
const FeaturePage = lazy(() => import('./features/genres/GenrePages').then((m) => ({ default: m.FeaturePage })))
const SellPage = lazy(() => import('./pages/SellPage').then((m) => ({ default: m.SellPage })))

/** ページの JS を読み込んでいるあいだの表示。ヘッダー(AppLayout)は出したまま、中身だけ待つ */
function PageLoading() {
  return (
    <Center mih={240} role="status" aria-label="ページを読み込んでいます">
      <Loader />
    </Center>
  )
}

const page = (node: ReactNode) => <Suspense fallback={<PageLoading />}>{node}</Suspense>

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={page(<LoginPage />)} />
        <Route path="items/:id" element={page(<ItemDetailPage />)} />
        <Route path="sell" element={<RequireAuth>{page(<SellPage />)}</RequireAuth>} />
        <Route path="me" element={<RequireAuth>{page(<MyPage />)}</RequireAuth>} />
        <Route path="about-ai" element={page(<AboutAiPage />)} />
        {/* ジャンル特集と期間限定の特集。ログインなしで見られる */}
        <Route path="genres/:slug" element={page(<GenrePage />)} />
        <Route path="features/:id" element={page(<FeaturePage />)} />
        {/* 規則の試し台。ログインなしで開ける(RequireAuth で包まない) */}
        <Route path="playground" element={page(<PlaygroundPage />)} />
        {/* AI ライブ競りの入口。一覧と番号での参加はログインなし、開催はページの中でログインを求める */}
        <Route path="live/new" element={page(<LiveAuctionCreatePage />)} />
        <Route path="*" element={page(<NotFoundPage />)} />
      </Route>
      {/* スマホの参加画面と会場の大画面は、ヘッダーなしの全面ステージにする(ログインなし) */}
      <Route path="live/:code" element={page(<LiveAuctionJoinPage />)} />
      <Route path="live/:code/screen" element={page(<LiveAuctionScreenPage />)} />
    </Routes>
  )
}

export default App
