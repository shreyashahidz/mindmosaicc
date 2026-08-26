import { useEffect } from 'react';
import { useStore } from '@/store/useStore';
import Login from '@/pages/login';
import Landing from '@/pages/landing';
import ControlCenter from '@/pages/control-center';
import DecisionLog from '@/pages/decision-log';
import EdgeCases from '@/pages/edge-cases';
import Benchmark from '@/pages/benchmark';
import HowItWorks from '@/pages/how-it-works';
import About from '@/pages/about';
import { 
  Heart, 
  Map, 
  FileText, 
  AlertOctagon, 
  Gauge, 
  HelpCircle, 
  Settings, 
  LogOut, 
  User as UserIcon,
  Compass
} from 'lucide-react';

export default function App() {
  const { 
    activePage, 
    setActivePage, 
    currentUser, 
    logout, 
    connectWebSocket, 
    isConnected 
  } = useStore();

  // Establish WebSocket connection on start
  useEffect(() => {
    connectWebSocket();
  }, []);

  // Auth Guard: If not logged in, force login page
  if (!currentUser) {
    return <Login />;
  }

  // Page router helper
  const renderPage = () => {
    switch (activePage) {
      case 'landing':
        return <Landing />;
      case 'control-center':
        return <ControlCenter />;
      case 'decision-log':
        return <DecisionLog />;
      case 'edge-cases':
        return <EdgeCases />;
      case 'benchmark':
        return <Benchmark />;
      case 'how-it-works':
        return <HowItWorks />;
      case 'about':
        return <About />;
      default:
        return <Landing />;
    }
  };

  const navItems = [
    { id: 'landing', label: 'Mission Briefing', icon: Compass },
    { id: 'control-center', label: 'Control Center', icon: Map },
    { id: 'decision-log', label: 'Decision Log', icon: FileText },
    { id: 'edge-cases', label: 'Edge Case Lab', icon: AlertOctagon },
    { id: 'benchmark', label: 'Benchmark Lab', icon: Gauge },
    { id: 'how-it-works', label: 'How It Works', icon: HelpCircle },
    { id: 'about', label: 'System Settings', icon: Settings },
  ];

  if (activePage === 'landing') {
    return (
      <div className="min-h-screen w-full flex flex-col relative overflow-x-hidden">
        {/* Full Screen Top Navbar */}
        <header className="h-20 bg-transparent px-8 flex items-center justify-between select-none shrink-0 z-50 fixed top-0 w-full text-white">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-700 rounded-xl text-white shadow-md shadow-teal-700/20">
              <Heart className="w-5 h-5 stroke-[2.5]" />
            </div>
            <span className="text-xl font-extrabold tracking-tight">RuralResQ</span>
          </div>

          {/* Nav menu links */}
          <nav className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-4 max-w-full">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-teal-700 text-white shadow-md'
                      : 'text-white/80 hover:bg-teal-700/20 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* User profile & controls */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 pl-4 border-l border-white/20">
              <div className="w-8 h-8 rounded-xl bg-teal-700/20 text-teal-200 border border-teal-500/30 flex items-center justify-center font-black text-xs">
                {currentUser?.username?.substring(0, 2).toUpperCase() || 'GU'}
              </div>
              <div className="hidden lg:block text-left">
                <p className="text-[11px] font-black text-white leading-none">{currentUser?.username || 'Guest'}</p>
                <p className="text-[9px] font-bold text-teal-300 mt-0.5 leading-none">{currentUser?.role || 'User'}</p>
              </div>
            </div>

            <button
              onClick={() => logout()}
              className="p-2 text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 rounded-xl transition-all cursor-pointer"
              title="Logout session"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Full-bleed Content */}
        <main className="flex-1 w-full pt-0">
          <Landing />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      {/* Background radial blurs */}
      <div className="absolute top-1/10 left-1/10 w-96 h-96 bg-teal-400/20 rounded-full blur-3xl" />
      <div className="absolute bottom-1/10 right-1/10 w-96 h-96 bg-purple-400/15 rounded-full blur-3xl" />

      {/* Main glass frame container (matches mockup dashboard frame) */}
      <div className="w-[96vw] h-[92vh] max-w-[1400px] glass-container rounded-[2.5rem] flex flex-col overflow-hidden shadow-2xl border border-white/50 backdrop-blur-3xl z-10 relative">
        
        {/* Header Navigation Bar */}
        <header className="h-20 bg-white/15 backdrop-blur-md border-b border-white/30 px-8 flex items-center justify-between select-none shrink-0">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-teal-700 rounded-xl text-white shadow-md shadow-teal-700/20 animate-pulse">
              <Heart className="w-5 h-5 stroke-[2.5]" />
            </div>
            <span className="text-xl font-extrabold text-teal-900 tracking-tight hidden sm:inline">RuralResQ</span>
          </div>

          {/* Nav menu links */}
          <nav className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-4 max-w-full">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'nav-active'
                      : 'text-teal-800/80 hover:bg-teal-700/10 hover:text-teal-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* User profile & controls */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-ping' : 'bg-red-500'}`} />
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider hidden md:inline">
                {isConnected ? 'Syncing' : 'Offline'}
              </span>
            </div>

            <div className="flex items-center gap-2.5 pl-4 border-l border-teal-700/15">
              <div className="w-8 h-8 rounded-xl bg-teal-700/15 text-teal-800 flex items-center justify-center font-black text-xs">
                {currentUser.username.substring(0, 2).toUpperCase()}
              </div>
              <div className="hidden lg:block text-left">
                <p className="text-[11px] font-black text-slate-800 leading-none">{currentUser.username}</p>
                <p className="text-[9px] font-bold text-teal-600 mt-0.5 leading-none">{currentUser.role}</p>
              </div>
            </div>

            <button
              onClick={() => logout()}
              className="p-2 text-rose-700 hover:bg-rose-500/15 hover:text-rose-800 rounded-xl transition-all cursor-pointer"
              title="Logout session"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Content Panel */}
        <main className="flex-1 p-6 md:p-8 overflow-y-auto no-scrollbar relative">
          {renderPage()}
        </main>
      </div>
    </div>
  );
}
