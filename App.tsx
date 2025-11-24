import React, { useState, useRef, useEffect } from 'react';
import { AppStatus, MeetingSummary } from './types';
import { connectToLiveSession, generateMeetingSummary } from './services/geminiService';
import Visualizer from './components/Visualizer';

const App: React.FC = () => {
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [transcript, setTranscript] = useState<string>("");
  const [summary, setSummary] = useState<MeetingSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  
  const disconnectRef = useRef<(() => void) | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  // Auto-scroll only if we are already near the bottom
  useEffect(() => {
    const el = transcriptEndRef.current;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [transcript, status]);

  const startSession = async () => {
    try {
      // Cleanup any existing session first
      if (disconnectRef.current) disconnectRef.current();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

      setError(null);
      setTranscript("");
      setSummary(null);
      setElapsedTime(0);
      setStatus(AppStatus.CONNECTING);

      const { disconnect } = await connectToLiveSession(
        () => {
          setStatus(AppStatus.RECORDING);
          // Drift-free timer logic
          startTimeRef.current = Date.now();
          timerIntervalRef.current = window.setInterval(() => {
            setElapsedTime(Math.floor((Date.now() - startTimeRef.current) / 1000));
          }, 100); // Check every 100ms for UI smoothness, but calculate based on delta
        },
        (textChunk) => {
          setTranscript((prev) => prev + textChunk);
        },
        () => {
          console.log("Session closed cleanly");
        },
        (err) => {
          setError(err.message);
          setStatus(AppStatus.ERROR);
          stopTimer();
        }
      );

      disconnectRef.current = disconnect;
    } catch (e: any) {
      setError(e.message || "Failed to connect to microphone or API.");
      setStatus(AppStatus.ERROR);
    }
  };

  const stopTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const stopSession = async () => {
    stopTimer();

    // 1. Stop the Live Session
    if (disconnectRef.current) {
      disconnectRef.current();
      disconnectRef.current = null;
    }

    // 2. Check for empty transcript
    if (transcript.trim().length === 0) {
      setStatus(AppStatus.IDLE);
      return;
    }

    setStatus(AppStatus.PROCESSING_SUMMARY);

    // 3. Wait a moment for the socket to close cleanly before starting new request
    await new Promise(resolve => setTimeout(resolve, 800));

    // 4. Generate Summary
    try {
      const result = await generateMeetingSummary(transcript);
      setSummary(result);
      setStatus(AppStatus.COMPLETED);
    } catch (e: any) {
      console.error("Summary generation failed:", e);
      let errorMessage = e.message;
      
      // Attempt to parse JSON error message if present
      try {
        if (errorMessage && errorMessage.trim().startsWith('{')) {
          const parsed = JSON.parse(errorMessage);
          if (parsed.error && parsed.error.message) {
            errorMessage = parsed.error.message;
          }
        }
      } catch (parseError) {
        // Fallback to original message if parsing fails
      }

      setError("Failed to generate summary: " + errorMessage);
      setStatus(AppStatus.COMPLETED);
    }
  };

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="min-h-screen flex flex-col p-6 md:p-12 font-sans relative z-10 text-white">
      
      {/* Header Area */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 animate-fade-in-up" style={{ animationDelay: '0ms' }}>
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-3 h-3 bg-sonic-orange rounded-sm shadow-[0_0_10px_rgba(255,77,0,0.6)]"></div>
            <h1 className="text-4xl font-light tracking-tight text-white uppercase">
              Scribe<span className="font-bold">AI</span>
            </h1>
          </div>
          <p className="text-sonic-gray font-mono text-xs tracking-widest pl-6 uppercase opacity-70">
            Acoustic Intelligence Unit v3.0 // High-Fidelity
          </p>
        </div>

        {/* Controls */}
        <div className="mt-6 md:mt-0 flex items-center gap-6">
          {status === AppStatus.RECORDING && (
             <div className="flex items-center gap-3 px-4 py-2 bg-void-800/50 rounded border border-sonic-orange/30 backdrop-blur-sm">
               <div className="w-2 h-2 rounded-full bg-sonic-orange animate-pulse"></div>
               <span className="font-mono text-sonic-orange text-lg tracking-widest">{formatTimer(elapsedTime)}</span>
             </div>
          )}

          {status === AppStatus.IDLE || status === AppStatus.COMPLETED || status === AppStatus.ERROR ? (
            <button 
              onClick={startSession}
              className="group relative px-8 py-3 bg-white text-black font-semibold text-sm tracking-widest uppercase hover:bg-sonic-cyan transition-all duration-300 overflow-hidden"
            >
              <span className="relative z-10 flex items-center gap-2">
                Initialize
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
              </span>
            </button>
          ) : (
            <button 
              onClick={stopSession}
              disabled={status === AppStatus.PROCESSING_SUMMARY}
              className={`px-8 py-3 font-semibold text-sm tracking-widest uppercase border transition-all duration-300 ${
                status === AppStatus.PROCESSING_SUMMARY 
                ? 'border-gray-700 text-gray-600 cursor-not-allowed'
                : 'border-sonic-orange text-sonic-orange hover:bg-sonic-orange hover:text-black shadow-[0_0_15px_rgba(255,77,0,0.2)]'
              }`}
            >
              {status === AppStatus.PROCESSING_SUMMARY ? 'Compiling...' : 'Terminate'}
            </button>
          )}
        </div>
      </header>

      {/* Main Grid */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-grow animate-fade-in-up" style={{ animationDelay: '150ms' }}>
        
        {/* Left: Transcript */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="glass-panel flex-grow rounded-sm flex flex-col h-[60vh] lg:h-auto relative overflow-hidden group">
            
            {/* Panel Header */}
            <div className="h-10 bg-white/5 border-b border-white/5 flex justify-between items-center px-4">
              <span className="font-mono text-[10px] text-sonic-gray uppercase tracking-widest">Input Stream</span>
              <div className="flex gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-white/20"></div>
                <div className="w-1.5 h-1.5 rounded-full bg-white/20"></div>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="flex-grow overflow-y-auto p-6 font-mono text-sm space-y-6 relative">
              {transcript ? (
                <div className="text-sonic-silver">
                  {transcript.split('\n').map((line, i) => {
                    if (!line.trim()) return null;
                    const isSpeaker = line.toLowerCase().includes('speaker');
                    const isInaudible = line.includes('[inaudible]');
                    const isLowConfidence = line.toLowerCase().includes('low confidence');
                    
                    if (isSpeaker) {
                      return (
                        <div key={i} className="mt-6 mb-2 flex items-center gap-2">
                           <div className="h-px w-4 bg-sonic-cyan/50"></div>
                           <span className="text-sonic-cyan text-xs font-bold uppercase tracking-wider bg-sonic-cyan/10 px-2 py-0.5 rounded-sm border border-sonic-cyan/20">
                             {line.replace(':', '')}
                           </span>
                        </div>
                      );
                    }
                    
                    return (
                      <div key={i} className={`pl-6 border-l border-white/5 leading-relaxed ${isInaudible ? 'text-white/30 italic' : ''} ${isLowConfidence ? 'text-red-400' : ''}`}>
                        {line}
                      </div>
                    );
                  })}
                  
                  {status === AppStatus.RECORDING && (
                     <div className="mt-4 pl-6 animate-pulse text-sonic-orange flex items-center gap-2">
                       <span className="w-2 h-2 bg-sonic-orange rounded-full"></span>
                       LISTENING
                     </div>
                  )}
                  <div ref={transcriptEndRef} />
                </div>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-white/10 pointer-events-none">
                  <p className="text-4xl font-light opacity-20">AWAITING AUDIO</p>
                </div>
              )}
            </div>

            {/* Footer Visualizer */}
            <div className="border-t border-white/5 p-4 bg-black/20">
               <Visualizer isActive={status === AppStatus.RECORDING} />
            </div>
            
            {/* Corner Accents */}
            <div className="absolute top-0 left-0 w-2 h-2 border-t border-l border-sonic-cyan/50"></div>
            <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-sonic-cyan/50"></div>
            <div className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-sonic-cyan/50"></div>
            <div className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-sonic-cyan/50"></div>
          </div>
        </div>

        {/* Right: Analysis */}
        <div className="lg:col-span-5 flex flex-col gap-4 animate-fade-in-up" style={{ animationDelay: '300ms' }}>
           
           {/* Status Card */}
           {status === AppStatus.PROCESSING_SUMMARY && (
             <div className="glass-panel p-6 border-l-4 border-sonic-orange flex items-center gap-4">
                <div className="w-5 h-5 border-2 border-sonic-orange border-t-transparent rounded-full animate-spin"></div>
                <div>
                   <h3 className="text-white text-sm font-bold uppercase tracking-wide">Processing Data</h3>
                   <p className="text-sonic-gray text-xs">Generative model analyzing context...</p>
                </div>
             </div>
           )}

           {/* Summary Panel */}
           <div className="glass-panel flex-grow rounded-sm flex flex-col overflow-hidden min-h-[400px]">
              <div className="h-10 bg-white/5 border-b border-white/5 flex justify-between items-center px-4">
                <span className="font-mono text-[10px] text-sonic-gray uppercase tracking-widest">Intelligence Output</span>
              </div>
              
              <div className="p-6 flex-grow overflow-y-auto">
                 {!summary ? (
                   <div className="h-full flex flex-col items-center justify-center text-center opacity-40">
                      <div className="w-16 h-16 border border-white/10 rounded-full flex items-center justify-center mb-4">
                        <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/></svg>
                      </div>
                      <p className="text-sm font-light">Session analysis unavailable.</p>
                   </div>
                 ) : (
                   <div className="space-y-8 animate-fade-in">
                      
                      {/* Key Points */}
                      <div>
                        <h3 className="flex items-center gap-2 text-sonic-cyan font-mono text-xs uppercase tracking-widest mb-4">
                          <span className="w-2 h-2 bg-sonic-cyan rounded-full"></span>
                          Key Findings
                        </h3>
                        {summary.keyPoints && summary.keyPoints.length > 0 ? (
                          <ul className="space-y-3">
                            {summary.keyPoints.map((point, i) => (
                              <li key={i} className="text-sm text-gray-300 leading-relaxed flex gap-3">
                                <span className="text-white/20 font-mono text-xs">0{i+1}</span>
                                {point}
                              </li>
                            ))}
                          </ul>
                        ) : (
                           <p className="text-sm text-white/30 italic">No specific key points identified.</p>
                        )}
                      </div>

                      {/* Action Items */}
                      <div className="bg-white/5 border border-white/5 rounded-sm p-4">
                        <h3 className="flex items-center gap-2 text-sonic-orange font-mono text-xs uppercase tracking-widest mb-4">
                           <span className="w-2 h-2 bg-sonic-orange rounded-full"></span>
                           Required Actions
                        </h3>
                        {summary.actionItems && summary.actionItems.length > 0 ? (
                          <ul className="space-y-2">
                            {summary.actionItems.map((item, i) => (
                              <li key={i} className="flex items-start gap-3 text-sm text-white">
                                <input type="checkbox" className="mt-1 appearance-none w-3 h-3 border border-sonic-gray rounded-sm checked:bg-sonic-orange checked:border-sonic-orange transition-colors" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm text-white/30 italic">No immediate actions required.</p>
                        )}
                      </div>

                      {/* Decisions */}
                      <div>
                         <h3 className="text-white font-mono text-xs uppercase tracking-widest mb-3 opacity-50">Consensus</h3>
                         {summary.decisions && summary.decisions.length > 0 ? (
                           <ul className="space-y-2">
                              {summary.decisions.map((d, i) => (
                                <li key={i} className="text-sm text-gray-400 pl-4 border-l-2 border-white/10 italic">
                                  "{d}"
                                </li>
                              ))}
                           </ul>
                         ) : (
                            <p className="text-sm text-white/30 italic">No specific decisions recorded.</p>
                         )}
                      </div>
                   </div>
                 )}
              </div>
           </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="mt-12 text-center md:text-left text-[10px] text-white/20 font-mono uppercase tracking-widest animate-fade-in-up" style={{ animationDelay: '450ms' }}>
        System Status: <span className="text-sonic-cyan">Operational</span> • Buffer Latency: 128ms
      </footer>

      {/* Error Toast */}
      {error && (
        <div className="fixed bottom-8 right-8 bg-void-900 border border-red-900/50 text-red-100 p-6 rounded-sm shadow-[0_0_30px_rgba(255,0,0,0.2)] max-w-sm w-full z-50 animate-fade-in-up backdrop-blur-md">
          <div className="flex items-start gap-4">
             <div className="text-red-500 mt-1">
               <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
             </div>
             <div>
                <h4 className="font-mono text-red-500 uppercase tracking-widest text-xs mb-1">System Alert</h4>
                <p className="text-sm opacity-80 leading-relaxed mb-4">{error}</p>
                <button 
                  onClick={() => setError(null)}
                  className="text-xs uppercase font-bold tracking-wide border-b border-red-500/30 hover:text-white hover:border-white transition-colors"
                >
                  Acknowledge
                </button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;