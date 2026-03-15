import { createOpenAI } from "@ai-sdk/openai"
import { generateText } from "ai"

export const maxDuration = 60

function getModel() {
  if (process.env.GLM_API_KEY) {
    return createOpenAI({
      apiKey: process.env.GLM_API_KEY,
      baseURL: "https://open.bigmodel.cn/api/paas/v4/",
    }).chat("glm-5")
  }
  if (process.env.OPENAI_API_KEY) {
    return createOpenAI({ apiKey: process.env.OPENAI_API_KEY })("gpt-4o-mini")
  }
  if (process.env.OPENROUTER_API_KEY) {
    return createOpenAI({
      apiKey: process.env.OPENROUTER_API_KEY,
      baseURL: "https://openrouter.ai/api/v1",
    }).chat("google/gemini-2.0-flash-001")
  }
  return createOpenAI({})("gpt-4o-mini")
}

interface AnalysisTask {
  id: string
  title: string
  prompt: string
}

function buildTasks(csvPreview: string, columns: string[], rowCount: number): AnalysisTask[] {
  const dataContext = `Dataset: ${rowCount} rows, ${columns.length} columns.
Columns: ${columns.join(", ")}
First rows (CSV):
${csvPreview}`

  return [
    {
      id: "overview",
      title: "Data Overview",
      prompt: `${dataContext}

Analyze this dataset and return a JSON object with exactly these fields:
{
  "rows": <number of rows>,
  "columns": <number of columns>,
  "columnDetails": [{"name": "<col>", "type": "numeric|text|date|boolean", "missing": <count>, "unique": <count>}],
  "summary": "<1-2 sentence description of what this data is about>"
}
Return ONLY valid JSON, no markdown.`,
    },
    {
      id: "distribution",
      title: "Distribution Analysis",
      prompt: `${dataContext}

Find the most interesting numeric column. Analyze its distribution.
Return a JSON object:
{
  "column": "<column name>",
  "min": <number>,
  "max": <number>,
  "mean": <number>,
  "median": <number>,
  "bins": [{"range": "<label>", "count": <number>}],
  "outliers": <count of values beyond 2 std devs>,
  "insight": "<1 sentence about the distribution shape or notable pattern>"
}
Create 6-8 bins. Return ONLY valid JSON, no markdown.`,
    },
    {
      id: "correlation",
      title: "Correlation & Patterns",
      prompt: `${dataContext}

Find the top 5 most interesting correlations or patterns between columns.
Return a JSON object:
{
  "pairs": [{"col1": "<name>", "col2": "<name>", "relationship": "positive|negative|none", "strength": <0-1>, "description": "<brief explanation>"}],
  "topInsight": "<the single most surprising finding in 1 sentence>"
}
Return ONLY valid JSON, no markdown.`,
    },
    {
      id: "trends",
      title: "Trends & Rankings",
      prompt: `${dataContext}

Identify the most interesting categorical or temporal patterns. Find the top/bottom items by key metrics.
Return a JSON object:
{
  "rankings": [{"label": "<category or time>", "value": <number>, "metric": "<what's being measured>"}],
  "trendDescription": "<1 sentence about the overall trend>",
  "chartType": "bar"
}
Limit to top 8 items. Return ONLY valid JSON, no markdown.`,
    },
    {
      id: "insights",
      title: "Key Insights",
      prompt: `${dataContext}

You are a senior data analyst. Provide the 3 most actionable insights from this data.
Return a JSON object:
{
  "insights": [
    {"title": "<short title>", "description": "<2-3 sentence explanation>", "importance": "high|medium|low"},
    {"title": "<short title>", "description": "<2-3 sentence explanation>", "importance": "high|medium|low"},
    {"title": "<short title>", "description": "<2-3 sentence explanation>", "importance": "high|medium|low"}
  ],
  "oneLiner": "<the single most important thing about this dataset in 1 sentence>"
}
Return ONLY valid JSON, no markdown.`,
    },
  ]
}

export async function POST(req: Request) {
  const { csvText, fileName } = await req.json()

  if (!csvText || typeof csvText !== "string") {
    return Response.json({ error: "No CSV data provided" }, { status: 400 })
  }

  const lines = csvText.trim().split("\n")
  const columns = lines[0]?.split(",").map((c) => c.trim().replace(/^"|"$/g, "")) ?? []
  const rowCount = lines.length - 1
  const preview = lines.slice(0, Math.min(21, lines.length)).join("\n")

  const model = getModel()
  const tasks = buildTasks(preview, columns, rowCount)

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
      }

      send({ type: "meta", fileName, rowCount, columnCount: columns.length, columns })

      const promises = tasks.map(async (task) => {
        try {
          send({ type: "status", id: task.id, title: task.title, status: "running" })

          const { text } = await generateText({
            model,
            prompt: task.prompt,
            temperature: 0.1,
          })

          const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
          const parsed = JSON.parse(cleaned)
          send({ type: "result", id: task.id, title: task.title, status: "complete", data: parsed })
        } catch (e) {
          send({
            type: "result",
            id: task.id,
            title: task.title,
            status: "error",
            data: { error: e instanceof Error ? e.message : "Analysis failed" },
          })
        }
      })

      await Promise.all(promises)
      send({ type: "done" })
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  })
}
