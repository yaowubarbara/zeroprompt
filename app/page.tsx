"use client"

import { useState, useCallback, useRef } from "react"
import Papa from "papaparse"
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie,
} from "recharts"
import { Upload, FileSpreadsheet, Zap, Loader2, AlertCircle, Lightbulb, TrendingUp, BarChart3, Search, ArrowRight } from "lucide-react"

const COLORS = ["hsl(220,90%,56%)", "hsl(160,60%,45%)", "hsl(30,95%,55%)", "hsl(280,65%,60%)", "hsl(340,75%,55%)", "hsl(200,70%,50%)", "hsl(120,50%,40%)", "hsl(50,90%,50%)"]

type PanelStatus = "idle" | "running" | "complete" | "error"

interface PanelState {
  id: string
  title: string
  status: PanelStatus
  data: Record<string, unknown> | null
}

const INITIAL_PANELS: PanelState[] = [
  { id: "overview", title: "Data Overview", status: "idle", data: null },
  { id: "distribution", title: "Distribution Analysis", status: "idle", data: null },
  { id: "correlation", title: "Correlation & Patterns", status: "idle", data: null },
  { id: "trends", title: "Trends & Rankings", status: "idle", data: null },
  { id: "insights", title: "Key Insights", status: "idle", data: null },
]

const PANEL_ICONS: Record<string, React.ReactNode> = {
  overview: <FileSpreadsheet className="h-4 w-4" />,
  distribution: <BarChart3 className="h-4 w-4" />,
  correlation: <Search className="h-4 w-4" />,
  trends: <TrendingUp className="h-4 w-4" />,
  insights: <Lightbulb className="h-4 w-4" />,
}

export default function Home() {
  const [panels, setPanels] = useState<PanelState[]>(INITIAL_PANELS)
  const [phase, setPhase] = useState<"upload" | "analyzing" | "done">("upload")
  const [meta, setMeta] = useState<{ fileName: string; rowCount: number; columnCount: number; columns: string[] } | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const analyze = useCallback(async (file: File) => {
    setPhase("analyzing")
    setPanels(INITIAL_PANELS)
    setMeta(null)

    const text = await file.text()

    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText: text, fileName: file.name }),
    })

    if (!res.body) return

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      const lines = buffer.split("\n\n")
      buffer = lines.pop() || ""

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue
        try {
          const event = JSON.parse(line.slice(6))

          if (event.type === "meta") {
            setMeta({ fileName: event.fileName, rowCount: event.rowCount, columnCount: event.columnCount, columns: event.columns })
          } else if (event.type === "status") {
            setPanels((prev) => prev.map((p) => (p.id === event.id ? { ...p, status: "running" } : p)))
          } else if (event.type === "result") {
            setPanels((prev) =>
              prev.map((p) => (p.id === event.id ? { ...p, status: event.status, data: event.data } : p))
            )
          } else if (event.type === "done") {
            setPhase("done")
          }
        } catch {}
      }
    }
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragActive(false)
      const file = e.dataTransfer.files[0]
      if (file && (file.name.endsWith(".csv") || file.type === "text/csv")) {
        analyze(file)
      }
    },
    [analyze]
  )

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) analyze(file)
    },
    [analyze]
  )

  const handleTrySample = useCallback(async () => {
    const sampleCSV = `city,price,bedrooms,reviews,rating,type
Manhattan,250,2,145,4.8,Entire home
Brooklyn,120,1,89,4.5,Private room
Manhattan,450,3,234,4.9,Entire home
Queens,85,1,45,4.2,Private room
Brooklyn,175,2,167,4.7,Entire home
Manhattan,380,2,312,4.6,Entire home
Bronx,65,1,23,3.9,Private room
Brooklyn,95,1,78,4.3,Private room
Manhattan,520,4,189,4.8,Entire home
Queens,110,2,56,4.4,Entire home
Brooklyn,200,2,201,4.6,Entire home
Manhattan,310,2,278,4.7,Entire home
Staten Island,90,2,34,4.1,Entire home
Brooklyn,145,1,112,4.5,Private room
Manhattan,600,3,156,4.9,Entire home
Queens,130,2,67,4.3,Entire home
Brooklyn,160,2,189,4.6,Entire home
Manhattan,275,1,223,4.5,Private room
Bronx,75,1,19,3.8,Private room
Brooklyn,220,3,145,4.7,Entire home
Manhattan,490,3,267,4.8,Entire home
Queens,95,1,41,4.1,Private room
Brooklyn,180,2,156,4.6,Entire home
Manhattan,350,2,298,4.7,Entire home
Brooklyn,130,1,93,4.4,Private room`

    const blob = new Blob([sampleCSV], { type: "text/csv" })
    const file = new File([blob], "nyc_airbnb_sample.csv", { type: "text/csv" })
    analyze(file)
  }, [analyze])

  const reset = () => {
    setPhase("upload")
    setPanels(INITIAL_PANELS)
    setMeta(null)
  }

  const completedCount = panels.filter((p) => p.status === "complete" || p.status === "error").length

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="mx-auto max-w-7xl px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center">
              <Zap className="h-4 w-4 text-white" />
            </div>
            <span className="font-semibold text-lg">ZeroPrompt</span>
          </div>
          <p className="text-sm text-muted-foreground hidden sm:block">
            No chatbot. No prompts. Just insights.
          </p>
          {phase !== "upload" && (
            <button onClick={reset} className="text-sm text-blue-600 hover:underline">
              New Analysis
            </button>
          )}
        </div>
      </header>

      {/* Upload Phase */}
      {phase === "upload" && (
        <div className="mx-auto max-w-3xl px-6 pt-20 pb-32">
          <div className="text-center mb-12">
            <h1 className="text-4xl font-bold tracking-tight mb-3">
              Drop a CSV. Get insights.
            </h1>
            <p className="text-lg text-muted-foreground">
              5 AI agents analyze your data in parallel. Zero prompts needed.
            </p>
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-16 text-center transition-all ${
              dragActive
                ? "border-blue-500 bg-blue-50 scale-[1.02]"
                : "border-gray-300 hover:border-gray-400 hover:bg-gray-50"
            }`}
          >
            <Upload className={`mx-auto h-12 w-12 mb-4 ${dragActive ? "text-blue-500" : "text-gray-400"}`} />
            <p className="text-lg font-medium mb-1">
              {dragActive ? "Drop it!" : "Drag & drop your CSV file here"}
            </p>
            <p className="text-sm text-muted-foreground">or click to browse</p>
            <input ref={inputRef} type="file" accept=".csv" onChange={handleFileSelect} className="hidden" />
          </div>

          <div className="mt-6 text-center">
            <button
              onClick={handleTrySample}
              className="inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800 font-medium"
            >
              Try with sample data (NYC Airbnb)
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {/* How it works */}
          <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { step: "1", title: "Drop", desc: "Upload any CSV file" },
              { step: "2", title: "Analyze", desc: "5 AI agents work in parallel" },
              { step: "3", title: "Insights", desc: "Full report in ~30 seconds" },
            ].map((s) => (
              <div key={s.step} className="text-center">
                <div className="mx-auto h-10 w-10 rounded-full bg-blue-100 text-blue-600 font-bold flex items-center justify-center mb-3">
                  {s.step}
                </div>
                <p className="font-semibold">{s.title}</p>
                <p className="text-sm text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Analysis Phase */}
      {(phase === "analyzing" || phase === "done") && (
        <div className="mx-auto max-w-7xl px-6 py-8">
          {/* Progress bar */}
          {phase === "analyzing" && (
            <div className="mb-8">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">
                  Analyzing {meta?.fileName ?? "..."}
                </span>
                <span className="text-sm text-muted-foreground">{completedCount}/5 agents complete</span>
              </div>
              <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all duration-500"
                  style={{ width: `${(completedCount / 5) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* Meta info */}
          {meta && phase === "done" && (
            <div className="mb-6 flex flex-wrap gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700">
                <FileSpreadsheet className="h-3 w-3" />
                {meta.fileName}
              </span>
              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                {meta.rowCount.toLocaleString()} rows
              </span>
              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                {meta.columnCount} columns
              </span>
            </div>
          )}

          {/* Panels grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Insights panel spans full width */}
            {panels.map((panel) => (
              <div
                key={panel.id}
                className={`rounded-2xl border bg-white p-6 transition-all duration-500 ${
                  panel.id === "insights" ? "lg:col-span-2" : ""
                } ${
                  panel.status === "complete"
                    ? "opacity-100 shadow-sm"
                    : panel.status === "running"
                    ? "opacity-90"
                    : panel.status === "error"
                    ? "opacity-100 border-red-200"
                    : "opacity-50"
                }`}
              >
                <div className="flex items-center gap-2 mb-4">
                  <div className={`flex items-center justify-center h-7 w-7 rounded-lg ${
                    panel.status === "complete" ? "bg-blue-100 text-blue-600"
                    : panel.status === "running" ? "bg-yellow-100 text-yellow-600"
                    : panel.status === "error" ? "bg-red-100 text-red-600"
                    : "bg-gray-100 text-gray-400"
                  }`}>
                    {panel.status === "running" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : panel.status === "error" ? (
                      <AlertCircle className="h-4 w-4" />
                    ) : (
                      PANEL_ICONS[panel.id]
                    )}
                  </div>
                  <h3 className="font-semibold text-sm">{panel.title}</h3>
                  {panel.status === "running" && (
                    <span className="ml-auto text-xs text-muted-foreground">analyzing...</span>
                  )}
                </div>

                {panel.status === "idle" && (
                  <div className="space-y-2">
                    <div className="h-3 w-3/4 rounded bg-gray-100 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-gray-100 animate-pulse" />
                  </div>
                )}

                {panel.status === "running" && (
                  <div className="space-y-2">
                    <div className="h-3 w-full rounded bg-yellow-50 animate-pulse" />
                    <div className="h-3 w-2/3 rounded bg-yellow-50 animate-pulse" />
                    <div className="h-20 w-full rounded bg-yellow-50/50 animate-pulse mt-3" />
                  </div>
                )}

                {panel.status === "error" && (
                  <p className="text-sm text-red-600">{(panel.data as { error?: string })?.error ?? "Analysis failed"}</p>
                )}

                {panel.status === "complete" && panel.data && (
                  <PanelContent id={panel.id} data={panel.data} />
                )}
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-12 text-center text-xs text-muted-foreground pb-8">
            Built with the No-Chatbot philosophy. Inspired by{" "}
            <a href="https://dl.acm.org/doi/fullHtml/10.1145/3613904.3642462" target="_blank" rel="noopener noreferrer" className="underline">
              DirectGPT (CHI 2024)
            </a>
            {" "}and Beaudouin-Lafon&apos;s critique of chatbot interfaces.
          </div>
        </div>
      )}
    </main>
  )
}

function PanelContent({ id, data }: { id: string; data: Record<string, unknown> }) {
  if (id === "overview") {
    const d = data as { rows?: number; columns?: number; columnDetails?: { name: string; type: string; missing: number; unique: number }[]; summary?: string }
    return (
      <div>
        <p className="text-sm text-muted-foreground mb-3">{d.summary}</p>
        <div className="flex gap-4 mb-4">
          <div className="rounded-lg bg-blue-50 px-3 py-2">
            <p className="text-2xl font-bold text-blue-600">{d.rows?.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">rows</p>
          </div>
          <div className="rounded-lg bg-green-50 px-3 py-2">
            <p className="text-2xl font-bold text-green-600">{d.columns}</p>
            <p className="text-xs text-muted-foreground">columns</p>
          </div>
        </div>
        {d.columnDetails && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-1.5 pr-4">Column</th>
                  <th className="py-1.5 pr-4">Type</th>
                  <th className="py-1.5 pr-4">Missing</th>
                  <th className="py-1.5">Unique</th>
                </tr>
              </thead>
              <tbody>
                {d.columnDetails.map((col) => (
                  <tr key={col.name} className="border-b border-gray-50">
                    <td className="py-1.5 pr-4 font-medium">{col.name}</td>
                    <td className="py-1.5 pr-4">
                      <span className="rounded bg-gray-100 px-1.5 py-0.5">{col.type}</span>
                    </td>
                    <td className="py-1.5 pr-4">{col.missing}</td>
                    <td className="py-1.5">{col.unique}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  if (id === "distribution") {
    const d = data as { column?: string; min?: number; max?: number; mean?: number; median?: number; bins?: { range: string; count: number }[]; insight?: string }
    return (
      <div>
        <p className="text-xs text-muted-foreground mb-1">Column: <span className="font-medium text-foreground">{d.column}</span></p>
        <div className="flex gap-3 mb-3 text-xs">
          {[{ l: "Min", v: d.min }, { l: "Max", v: d.max }, { l: "Mean", v: d.mean }, { l: "Median", v: d.median }].map((s) => (
            <div key={s.l} className="rounded bg-gray-50 px-2 py-1">
              <span className="text-muted-foreground">{s.l}: </span>
              <span className="font-medium">{typeof s.v === "number" ? s.v.toLocaleString(undefined, { maximumFractionDigits: 1 }) : "—"}</span>
            </div>
          ))}
        </div>
        {d.bins && (
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={d.bins}>
              <XAxis dataKey="range" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {d.bins.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
        {d.insight && <p className="text-xs text-muted-foreground mt-2">{d.insight}</p>}
      </div>
    )
  }

  if (id === "correlation") {
    const d = data as { pairs?: { col1: string; col2: string; relationship: string; strength: number; description: string }[]; topInsight?: string }
    return (
      <div>
        {d.topInsight && (
          <div className="rounded-lg bg-purple-50 p-3 mb-3">
            <p className="text-sm font-medium text-purple-900">{d.topInsight}</p>
          </div>
        )}
        {d.pairs && (
          <div className="space-y-2">
            {d.pairs.map((pair, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <span className="font-medium min-w-0 truncate">{pair.col1}</span>
                <span className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                  pair.relationship === "positive" ? "bg-green-100 text-green-700"
                  : pair.relationship === "negative" ? "bg-red-100 text-red-700"
                  : "bg-gray-100 text-gray-600"
                }`}>
                  {pair.relationship} {(pair.strength * 100).toFixed(0)}%
                </span>
                <span className="font-medium min-w-0 truncate">{pair.col2}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (id === "trends") {
    const d = data as { rankings?: { label: string; value: number; metric: string }[]; trendDescription?: string }
    return (
      <div>
        {d.trendDescription && <p className="text-xs text-muted-foreground mb-3">{d.trendDescription}</p>}
        {d.rankings && (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={d.rankings} layout="vertical">
              <XAxis type="number" tick={{ fontSize: 10 }} />
              <YAxis dataKey="label" type="category" tick={{ fontSize: 10 }} width={80} />
              <Tooltip />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                {d.rankings.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    )
  }

  if (id === "insights") {
    const d = data as { insights?: { title: string; description: string; importance: string }[]; oneLiner?: string }
    return (
      <div>
        {d.oneLiner && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 mb-4">
            <p className="text-sm font-semibold text-amber-900">{d.oneLiner}</p>
          </div>
        )}
        {d.insights && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {d.insights.map((insight, i) => (
              <div key={i} className="rounded-lg border p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className={`h-2 w-2 rounded-full ${
                    insight.importance === "high" ? "bg-red-500"
                    : insight.importance === "medium" ? "bg-yellow-500"
                    : "bg-green-500"
                  }`} />
                  <h4 className="text-sm font-semibold">{insight.title}</h4>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{insight.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  return <pre className="text-xs overflow-auto">{JSON.stringify(data, null, 2)}</pre>
}
