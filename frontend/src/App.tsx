import React, { Suspense, useEffect } from 'react'
import { Toaster } from 'sonner'
import { BrowserRouter, Routes, Route, useParams } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import { initTheme, useUIStore } from './stores/uiStore'
import { useSettingsStore } from './stores/settingsStore'
import { persistLanguage } from './i18n'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Layout } from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Spinner } from './design-system/Spinner'

// Apply the persisted theme before React renders (avoids a flash of
// unstyled content). See stores/uiStore.ts initTheme().
initTheme()

const LoginPage = React.lazy(() => import('./pages/LoginPage'))
const RegisterPage = React.lazy(() => import('./pages/RegisterPage'))
const LandingPage = React.lazy(() => import('./pages/LandingPage'))
const DraftsPage = React.lazy(() => import('./pages/DraftsPage'))
const SharePage = React.lazy(() => import('./pages/SharePage'))
const WorldListPage = React.lazy(() => import('./pages/WorldListPage'))
const WorldTemplatesPage = React.lazy(() => import('./pages/WorldTemplatesPage'))
const WorldTemplateDetailPage = React.lazy(() => import('./pages/WorldTemplateDetailPage'))
const WorldDetailPage = React.lazy(() => import('./pages/WorldDetailPage'))
const WorldCreatePage = React.lazy(() => import('./pages/WorldCreatePage'))
const PlaythroughPage = React.lazy(() => import('./pages/PlaythroughPage'))
const CharacterCreatePage = React.lazy(() => import('./pages/CharacterCreatePage'))
const StoryReaderPage = React.lazy(() => import('./pages/StoryReaderPage'))
const SettingsPage = React.lazy(() => import('./pages/SettingsPage'))
const GalleryPage = React.lazy(() => import('./pages/GalleryPage'))
const AchievementsPage = React.lazy(() => import('./pages/AchievementsPage'))
const ChroniclePage = React.lazy(() => import('./pages/ChroniclePage'))
const FateThreadsPage = React.lazy(() => import('./pages/FateThreadsPage'))
const FriendsPage = React.lazy(() => import('./pages/FriendsPage'))
const MapCustomizePage = React.lazy(() => import('./pages/MapCustomizePage'))
const PlayMapPage = React.lazy(() => import('./pages/PlayMapPage'))
const DiscoverPage = React.lazy(() => import('./pages/DiscoverPage'))
const DiscoverWorldPage = React.lazy(() => import('./pages/DiscoverWorldPage'))
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage'))

/** Keyed by playthroughId so switching runs remounts the reader with clean
 *  local state instead of reusing the previous run's component instance. */
function StoryReaderRoute() {
  const { playthroughId } = useParams<{ playthroughId: string }>()
  return <StoryReaderPage key={playthroughId} />
}

function App() {
  const loadUser = useAuthStore(s => s.loadUser)
  const isAuthenticated = useAuthStore(s => s.isAuthenticated)
  const theme = useUIStore(s => s.theme)
  const fetchSettings = useSettingsStore(s => s.fetchSettings)
  const serverLanguage = useSettingsStore(s => s.settings?.language)

  useEffect(() => {
    loadUser()
  }, [loadUser])

  // Fetch settings from server as soon as user is authenticated
  useEffect(() => {
    if (isAuthenticated) {
      fetchSettings()
    }
  }, [isAuthenticated, fetchSettings])

  // Sync theme to DOM whenever it changes (zustand persist hydrates state
  // but doesn't touch the DOM). uiStore.setTheme already writes
  // data-theme; this effect keeps React state and DOM in sync if a theme
  // is applied from outside the store.
  useEffect(() => {
    useUIStore.getState().setTheme(theme)
  }, [theme])

  // Sync server language → local store once fetched.
  // The local theme is ALWAYS the source of truth — the server theme is
  // only a fallback for fresh installs with no local theme persisted.
  // We deliberately do NOT seed from the server on boot: the user's
  // local theme choice must survive F5 refreshes.
  useEffect(() => {
    if (serverLanguage) {
      persistLanguage(serverLanguage)
    }
  }, [serverLanguage])

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><Spinner size="lg" className="h-8 w-8 text-info" /></div>}>
          <Routes>
            {/* Public routes — no authenticated shell (FE-03) */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/share/:token" element={<SharePage />} />

            {/* Authenticated shell */}
            <Route path="/*" element={
            <Layout>
              <Routes>

                {/* Protected Routes */}
                <Route path="/worlds" element={<ProtectedRoute><WorldListPage /></ProtectedRoute>} />
                <Route path="/worlds/create" element={<ProtectedRoute><WorldCreatePage /></ProtectedRoute>} />
                <Route path="/worlds/templates" element={<ProtectedRoute><WorldTemplatesPage /></ProtectedRoute>} />
                <Route path="/worlds/templates/:templateId" element={<ProtectedRoute><WorldTemplateDetailPage /></ProtectedRoute>} />
                <Route path="/worlds/:id" element={<ProtectedRoute><WorldDetailPage /></ProtectedRoute>} />
                <Route path="/worlds/:worldId/playthroughs/:id" element={<ProtectedRoute><PlaythroughPage /></ProtectedRoute>} />
                <Route path="/play/:playthroughId" element={<ProtectedRoute><StoryReaderRoute /></ProtectedRoute>} />
                <Route path="/play/:playthroughId/threads" element={<ProtectedRoute><FateThreadsPage /></ProtectedRoute>} />
                <Route path="/playthroughs/:playthroughId/map" element={<ProtectedRoute><PlayMapPage /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
                <Route path="/gallery" element={<ProtectedRoute><GalleryPage /></ProtectedRoute>} />
                <Route path="/achievements" element={<ProtectedRoute><AchievementsPage /></ProtectedRoute>} />
                <Route path="/chronicle/:playthroughId" element={<ProtectedRoute><ChroniclePage /></ProtectedRoute>} />
                <Route path="/friends" element={<ProtectedRoute><FriendsPage /></ProtectedRoute>} />
                <Route path="/discover" element={<ProtectedRoute><DiscoverPage /></ProtectedRoute>} />
                <Route path="/discover/worlds/:id" element={<ProtectedRoute><DiscoverWorldPage /></ProtectedRoute>} />
                <Route path="/worlds/:worldId/map/customize" element={<ProtectedRoute><MapCustomizePage /></ProtectedRoute>} />
                <Route path="/worlds/:worldId/playthroughs/:playthroughId/characters/create" element={<ProtectedRoute><CharacterCreatePage /></ProtectedRoute>} />
                <Route path="/drafts" element={<ProtectedRoute><DraftsPage /></ProtectedRoute>} />

                {/* Catch-all: unknown paths show a recoverable 404, not a blank shell */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Layout>
          } />
          </Routes>
        </Suspense>
        <Toaster
          position="bottom-right"
          theme={theme === 'mist' || theme === 'library' ? 'light' : 'dark'}
          richColors
          toastOptions={{
            className: 'font-sans',
            duration: 4000,
          }}
        />
      </BrowserRouter>
    </ErrorBoundary>
  )
}

export default App
