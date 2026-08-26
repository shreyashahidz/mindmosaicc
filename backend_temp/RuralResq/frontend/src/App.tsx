import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useWsSync } from '@/store/useWsSync'
import ControlCenter from '@/pages/ControlCenter'
import DecisionLogPage from '@/pages/DecisionLogPage'
import EdgeCaseLabPage from '@/pages/EdgeCaseLabPage'
import BenchmarkLabPage from '@/pages/BenchmarkLabPage'
import SettingsPage from '@/pages/SettingsPage'
import LandingPage from '@/pages/LandingPage'
import HowItWorksPage from '@/pages/HowItWorksPage'
import AboutPage from '@/pages/AboutPage'
import LoginPage from '@/pages/LoginPage'

function App() {
  useWsSync()
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/control" element={<ControlCenter />} />
        <Route path="/decisions" element={<DecisionLogPage />} />
        <Route path="/edge-cases" element={<EdgeCaseLabPage />} />
        <Route path="/benchmark" element={<BenchmarkLabPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
