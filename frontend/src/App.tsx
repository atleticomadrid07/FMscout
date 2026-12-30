import { Route, Routes } from 'react-router'

import { AppShell } from './components/AppShell'
import { ComparePage } from './pages/ComparePage'
import { GroupsPage } from './pages/GroupsPage'
import { HomePage } from './pages/HomePage'
import { NotFound } from './pages/Placeholder'
import { PlayerPage } from './pages/PlayerPage'
import { PlayersPage } from './pages/PlayersPage'

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="players" element={<PlayersPage />} />
        <Route path="players/:id" element={<PlayerPage />} />
        <Route path="groups" element={<GroupsPage />} />
        <Route path="groups/:role" element={<GroupsPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
