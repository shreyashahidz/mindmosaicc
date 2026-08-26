import { useState } from 'react';
import { useStore, User } from '@/store/useStore';
import { Shield, Key, Heart } from 'lucide-react';

export default function Login() {
  const login = useStore(state => state.login);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<User['role']>('Dispatcher');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    login(username.trim(), role);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      {/* Background circles for cool glassmorphism effect */}
      <div className="absolute top-1/4 left-1/4 w-72 h-72 bg-teal-300/30 rounded-full blur-3xl" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-300/25 rounded-full blur-3xl" />

      <div className="w-full max-w-md glass-container rounded-[2.5rem] p-8 md:p-12 relative z-10 shadow-2xl">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-4 bg-teal-700/10 rounded-3xl mb-4 text-teal-800">
            <Heart className="w-10 h-10 stroke-[2] animate-pulse text-teal-700" />
          </div>
          <h1 className="text-3xl font-extrabold text-teal-900 tracking-tight">RuralResQ</h1>
          <p className="text-slate-600 mt-2 font-medium">Rural Emergency Routing & Resource Dispatch</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">Operator Username</label>
            <div className="relative">
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="Enter your name or ID"
                required
                className="w-full px-4 py-3.5 pl-11 rounded-2xl border border-white/50 glass-input text-slate-800 font-medium placeholder-slate-400"
              />
              <Key className="w-4 h-4 text-slate-400 absolute left-4 top-4.5" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">Select Command Role</label>
            <div className="grid grid-cols-2 gap-3">
              {(['Dispatcher', 'Doctor', 'Hospital Admin', 'System Admin'] as User['role'][]).map(r => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`px-4 py-3 rounded-2xl border text-xs font-bold transition-all flex flex-col items-center justify-center gap-1.5 ${
                    role === r
                      ? 'bg-teal-700 border-teal-600 text-white shadow-lg shadow-teal-700/25 scale-[1.02]'
                      : 'bg-white/40 border-white/50 text-slate-700 hover:bg-white/60'
                  }`}
                >
                  <Shield className={`w-4 h-4 ${role === r ? 'text-teal-200' : 'text-slate-400'}`} />
                  {r}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-4 bg-gradient-to-r from-teal-700 to-teal-600 hover:from-teal-800 hover:to-teal-700 text-white font-bold rounded-2xl shadow-xl shadow-teal-700/20 transition-all transform active:scale-[0.99] mt-2 cursor-pointer"
          >
            Access Control Center
          </button>
        </form>

        <div className="mt-8 text-center text-xs text-slate-500 font-medium">
          RuralResQ Command Platform © 2026. Secured Hackathon Demo.
        </div>
      </div>
    </div>
  );
}
