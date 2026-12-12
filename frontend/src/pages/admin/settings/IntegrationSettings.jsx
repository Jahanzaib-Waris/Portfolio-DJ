import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAiSettings, saveAiSettings, testOllamaConnection } from '../../../api/aiClient'
import { testApolloConnection } from '../../../api/apolloClient'
import { inputClass } from '../../../components/admin/formStyles'
import { useToast } from '../../../components/admin/toastStore'
import StatusPanel from '../../../components/StatusPanel'
import SystemButton from '../../../components/SystemButton'

export default function IntegrationSettings() {
  const toast = useToast()
  const [apolloResult, setApolloResult] = useState(null)
  const [testingApollo, setTestingApollo] = useState(false)
  const [aiProvider, setAiProvider] = useState('algorithmic') // 'ollama' | 'algorithmic'
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434')
  const [ollamaModel, setOllamaModel] = useState('llama3.2')
  const [testingAi, setTestingAi] = useState(false)
  const [aiTestResult, setAiTestResult] = useState(null)

  useEffect(() => {
    document.title = 'API Integrations — Control Panel'
    const ai = getAiSettings()
    setAiProvider(ai.provider)
    setOllamaUrl(ai.ollamaUrl)
    setOllamaModel(ai.ollamaModel)
  }, [])

  const handleTestApollo = async () => {
    setTestingApollo(true)
    setApolloResult(null)
    try {
      const res = await testApolloConnection()
      setApolloResult({ ok: true, message: res.message || 'Connected to Apollo.io' })
      toast.success('Apollo.io is connected.')
    } catch (err) {
      setApolloResult({ ok: false, message: err.message || 'Connection failed' })
      toast.error(err.message || 'Connection failed')
    } finally {
      setTestingApollo(false)
    }
  }

  const handleTestAi = async () => {
    setTestingAi(true)
    setAiTestResult(null)
    try {
      const res = await testOllamaConnection(ollamaUrl)
      setAiTestResult({ ok: true, message: res.message })
      toast.success(res.message)
    } catch (err) {
      setAiTestResult({ ok: false, message: err.message })
      toast.error(err.message)
    } finally {
      setTestingAi(false)
    }
  }

  const handleSave = () => {
    saveAiSettings({ aiProvider, ollamaUrl: ollamaUrl.trim(), ollamaModel: ollamaModel.trim() })
    toast.success('AI engine settings saved in this browser.')
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-panel-edge">
        <div>
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
            <Link to="/admin" className="hover:text-white transition-colors">Admin</Link>
            <span className="text-slate-600 font-mono">/</span>
            <span className="text-slate-400">Settings</span>
            <span className="text-slate-600 font-mono">/</span>
            <span className="text-slate-200">API Integrations</span>
          </nav>
          <h1 className="text-2xl font-bold font-display tracking-tight text-white sm:text-3xl">API Integrations</h1>
          <p className="mt-1 text-sm text-slate-400">
            Check the Apollo.io connection and choose the engine for the AI Cold Pitch Engine.
          </p>
        </div>
        <SystemButton type="button" variant="primary" onClick={handleSave}>
          Save Configuration
        </SystemButton>
      </div>

      <StatusPanel glow={false} className="p-4 sm:p-6 space-y-4">
        <div className="pb-4 border-b border-panel-edge">
          <h2 className="text-lg font-bold text-white">Apollo.io Contact Enrichment</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Powers &quot;Find Decision-Maker &amp; Verified Email&quot; in CRM and Client Radar. The key is a server secret
            and is never typed into or stored in the browser.
          </p>
        </div>
        <div className="rounded-lg bg-abyss/60 border border-panel-edge p-3.5 text-xs text-slate-400 space-y-1.5">
          <p>To set or change the key, run this from the repository root (the key stays out of any file):</p>
          <pre className="p-2 rounded bg-abyss font-mono text-xs text-neon-blue overflow-x-auto">
            supabase secrets set APOLLO_API_KEY=your-key --project-ref fbeegpzrbocqgyxeqqtc
          </pre>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleTestApollo}
            disabled={testingApollo}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-neon-blue/15 border border-neon-blue/40 text-neon-blue hover:bg-neon-blue/25 transition-all disabled:opacity-40"
          >
            {testingApollo ? 'Testing Apollo Connection...' : 'Test Connection'}
          </button>
          {apolloResult && (
            <span
              className={`text-xs px-3 py-1.5 rounded-lg border ${
                apolloResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              }`}
            >
              {apolloResult.ok ? '✓' : '✗'} {apolloResult.message}
            </span>
          )}
        </div>
      </StatusPanel>

      <StatusPanel glow={false} className="p-4 sm:p-6 space-y-4 sm:space-y-6">
        <div className="pb-4 border-b border-panel-edge">
          <h2 className="text-lg font-bold text-white">AI Engine</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Pitch generation uses the built-in formulas or a local Ollama model. No AI provider key is needed or stored.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { id: 'algorithmic', label: 'Built-in Formulas', desc: 'No setup needed' },
            { id: 'ollama', label: 'Local Ollama', desc: 'Your own computer or tunnel' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setAiProvider(p.id)
                setAiTestResult(null)
              }}
              className={`p-3 rounded-xl border text-left transition-all ${
                aiProvider === p.id
                  ? 'border-neon-blue bg-neon-blue/15 text-white'
                  : 'border-panel-edge bg-abyss/40 text-slate-400 hover:text-slate-200 hover:border-slate-500'
              }`}
            >
              <div className="text-xs font-bold">{p.label}</div>
              <div className="text-xs text-slate-400 mt-0.5">{p.desc}</div>
            </button>
          ))}
        </div>

        {aiProvider === 'ollama' && (
          <div className="rounded-xl bg-abyss/60 border border-panel-edge p-3.5 sm:p-5">
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                      Ollama Base URL
                    </label>
                    <input
                      type="text"
                      value={ollamaUrl}
                      onChange={(e) => setOllamaUrl(e.target.value)}
                      placeholder="http://localhost:11434"
                      className={`${inputClass} font-mono text-xs`}
                    />
                    <span className="text-xs text-slate-400 mt-1 block">
                      Local: <code>http://localhost:11434</code> or Cloudflare Tunnel HTTPS URL
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                      Model Name
                    </label>
                    <input
                      type="text"
                      value={ollamaModel}
                      onChange={(e) => setOllamaModel(e.target.value)}
                      placeholder="llama3.2"
                      className={`${inputClass} font-mono text-xs`}
                    />
                    <span className="text-xs text-slate-400 mt-1 block">
                      e.g. <code>llama3.2</code>, <code>mistral</code>, <code>qwen2.5</code>, <code>deepseek-r1</code>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleTestAi}
                    disabled={testingAi}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-neon-indigo/20 border border-neon-indigo/50 text-neon-indigo hover:bg-neon-indigo/30 transition-all disabled:opacity-40 flex items-center gap-2"
                  >
                    {testingAi ? (
                      <>
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-neon-indigo border-t-transparent" />
                        Connecting to Local Ollama...
                      </>
                    ) : (
                      <>
                         Test Local Connection
                      </>
                    )}
                  </button>

                  {aiTestResult && (
                    <span
                      className={`text-xs px-3 py-1.5 rounded-lg border flex items-center gap-1.5 ${
                        aiTestResult.ok
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                          : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                      }`}
                    >
                      {aiTestResult.ok ? '✓' : '✗'} {aiTestResult.message}
                    </span>
                  )}
                </div>

                <div className="rounded-lg bg-panel border border-panel-edge p-3.5 text-xs text-slate-400 space-y-1.5">
                  <p className="font-semibold text-slate-300 flex items-center gap-1">
                     Local Ollama Browser Quick-Start:
                  </p>
                  <p>
                    To allow your browser to connect to a local Ollama daemon, start it with CORS enabled:
                  </p>
                  <pre className="p-2 rounded bg-abyss font-mono text-xs text-neon-blue overflow-x-auto">
                    OLLAMA_ORIGINS=&quot;*&quot; ollama serve
                  </pre>
                  <p className="text-xs text-slate-400">
                    On the production site (<code>https://jerry-dev-studio.web.app</code>), forward your Ollama port using Cloudflare Tunnel (<code>cloudflared tunnel --url http://localhost:11434</code>) and paste the HTTPS URL above to bypass HTTPS mixed content restrictions.
                  </p>
                </div>
              </div>
          </div>
        )}

        {aiProvider === 'algorithmic' && (
          <div className="rounded-xl bg-abyss/40 border border-panel-edge p-4 text-xs text-slate-300 space-y-1">
            <p className="font-semibold text-white">Built-in formulas active</p>
            <p className="text-slate-400">
              The CRM writes pitches for the 3 core angles from templates, using the client&apos;s tech stack and job notes.
            </p>
          </div>
        )}
      </StatusPanel>
    </div>
  )
}
