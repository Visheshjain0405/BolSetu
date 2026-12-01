import { useState } from "react";
import { Mic, LayoutDashboard } from "lucide-react";
import VoiceAssistant from "./components/VoiceAssistant";
import Dashboard from "./components/Dashboard";

function App() {
  const [activeTab, setActiveTab] = useState("voice");

  return (
    <div className="min-h-screen bg-stone-50">
      <nav className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-600 text-white font-bold">
              B
            </div>
            <div>
              <span className="text-lg font-bold text-gray-900">BolSetu</span>
              <span className="ml-2 hidden text-xs text-gray-400 sm:inline">
                Your Business, Just Speak.
              </span>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-gray-100 p-1">
            <button
              onClick={() => setActiveTab("voice")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === "voice"
                  ? "bg-white text-green-700 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <Mic size={16} />
              Voice
            </button>
            <button
              onClick={() => setActiveTab("dashboard")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === "dashboard"
                  ? "bg-white text-green-700 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <LayoutDashboard size={16} />
              Dashboard
            </button>
          </div>
        </div>
      </nav>

      {activeTab === "voice" ? <VoiceAssistant /> : <Dashboard />}
    </div>
  );
}

export default App;
