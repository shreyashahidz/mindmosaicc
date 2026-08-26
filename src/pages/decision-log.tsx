import { useEffect, useState } from 'react';
import { useStore } from '@/store/useStore';
import { Search, ChevronDown, ChevronUp, FileText, Download, Check, AlertTriangle } from 'lucide-react';

interface DecisionLogItem {
  timestamp: number;
  emergency_id: string;
  patient_name: string;
  severity: number;
  status: string;
  summary: string;
  trace: string[];
}

export default function DecisionLog() {
  const { isConnected } = useStore();
  const [logs, setLogs] = useState<DecisionLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchLogs = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/decision-logs');
      const data = await res.json();
      setLogs(data);
    } catch (e) {
      console.error("Error fetching decision logs:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 2000);
    return () => clearInterval(interval);
  }, []);

  const toggleExpand = (id: string) => {
    setExpandedId(prev => (prev === id ? null : id));
  };

  // Filtered logs
  const filteredLogs = logs.filter(log => {
    const term = search.toLowerCase();
    return (
      log.patient_name.toLowerCase().includes(term) ||
      log.emergency_id.toLowerCase().includes(term) ||
      log.summary.toLowerCase().includes(term) ||
      log.status.toLowerCase().includes(term)
    );
  }).reverse(); // Latest first

  // Export functions
  const exportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(logs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `ruralresq_dispatch_decisions_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const exportCSV = () => {
    const headers = ['Timestamp', 'Emergency ID', 'Patient', 'Severity', 'Status', 'Summary'];
    const rows = logs.map(l => [
      new Date(l.timestamp * 1000).toISOString(),
      l.emergency_id,
      l.patient_name,
      l.severity,
      l.status,
      l.summary.replace(/,/g, ';') // escape commas
    ]);
    
    let csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", encodeURI(csvContent));
    downloadAnchor.setAttribute("download", `ruralresq_dispatch_decisions_${Date.now()}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <p className="text-sm font-semibold text-teal-700 tracking-wider">Explainable AI Trace</p>
          <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Decision Log & Trace</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={exportJSON}
            className="px-4 py-2.5 bg-white/70 hover:bg-white text-teal-800 border border-teal-200 rounded-xl font-bold flex items-center gap-1.5 shadow-sm text-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
          <button
            onClick={exportCSV}
            className="px-4 py-2.5 bg-white/70 hover:bg-white text-teal-800 border border-teal-200 rounded-xl font-bold flex items-center gap-1.5 shadow-sm text-xs cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="glass-card rounded-[2.5rem] p-6 md:p-8 shadow-sm space-y-6">
        {/* Search bar and info */}
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="relative w-full md:max-w-md">
            <input
              type="text"
              placeholder="Search by patient, ID, status or rejections..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full px-4 py-3 pl-11 rounded-2xl border border-white/50 glass-input text-slate-800 font-medium placeholder-slate-400"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-4" />
          </div>
          <div className="text-xs font-semibold text-teal-800 bg-teal-50 px-3 py-1.5 rounded-full border border-teal-100">
            {filteredLogs.length} Decisions Logged • {isConnected ? "Connected to Engine" : "Offline"}
          </div>
        </div>

        {/* Logs list */}
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600"></div>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-20 text-slate-500 italic">
            No dispatch decisions matching the current search parameters are logged.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredLogs.map(log => {
              const isExpanded = expandedId === log.emergency_id;
              const isFailed = log.status.toLowerCase().includes('failed');
              
              return (
                <div
                  key={log.emergency_id}
                  className={`border rounded-[2rem] overflow-hidden transition-all duration-300 ${
                    isExpanded 
                      ? 'bg-white/80 border-teal-200/50 shadow-md shadow-slate-200/50' 
                      : 'bg-white/55 border-white/40 hover:bg-white/70'
                  }`}
                >
                  {/* Card Header summary */}
                  <div
                    onClick={() => toggleExpand(log.emergency_id)}
                    className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start gap-4">
                      <div className={`p-3 rounded-2xl mt-0.5 ${isFailed ? 'bg-rose-100 text-rose-700' : 'bg-teal-100 text-teal-700'}`}>
                        {isFailed ? <AlertTriangle className="w-5 h-5" /> : <Check className="w-5 h-5 stroke-[2.5]" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-extrabold text-slate-800">{log.patient_name}</h4>
                          <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded font-semibold">
                            ID: {log.emergency_id}
                          </span>
                          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                            log.severity === 5 ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-700'
                          }`}>
                            Severity {log.severity}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-600 mt-1">{log.summary}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-6">
                      <div className="text-right">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Timestamp</p>
                        <p className="text-xs font-mono font-bold text-slate-700 mt-0.5">
                          {new Date(log.timestamp * 1000).toLocaleTimeString()}
                        </p>
                      </div>
                      <div>
                        {isExpanded ? (
                          <ChevronUp className="w-5 h-5 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expandable Trace log detail */}
                  {isExpanded && (
                    <div className="px-6 pb-6 border-t border-slate-100 bg-teal-50/20">
                      <div className="pt-4 space-y-2">
                        <h5 className="text-xs font-black text-teal-800 uppercase tracking-wider mb-3">Explainable Algorithmic Trace</h5>
                        <div className="font-mono text-xs text-slate-700 space-y-1.5 bg-slate-950 text-slate-200 p-5 rounded-2xl shadow-inner max-h-[300px] overflow-y-auto custom-scrollbar">
                          {log.trace.map((t, idx) => (
                            <div key={idx} className="flex gap-2 items-start py-0.5">
                              <span className="text-slate-500 select-none">{(idx+1).toString().padStart(2, '0')}</span>
                              <span className="text-emerald-400">➔</span>
                              <span className="break-all whitespace-pre-wrap">{t}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
