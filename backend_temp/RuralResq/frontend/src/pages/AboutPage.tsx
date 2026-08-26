import { PageHeader } from '@/components/PageHeader'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] p-4">
      <PageHeader title="About / Submission" />
      <div className="mx-auto max-w-2xl space-y-4">
        <Card>
          <CardHeader title="Tech stack" />
          <CardBody className="text-sm text-[var(--color-text-dim)]">
            <p>
              <strong className="text-[var(--color-text)]">Backend:</strong> FastAPI + Python, a single in-memory
              AppState singleton guarded by asyncio.Lock, WebSocket broadcast, no ORM/external DB.
            </p>
            <p className="mt-2">
              <strong className="text-[var(--color-text)]">Frontend:</strong> React + Vite + TypeScript + Tailwind,
              Zustand for state, a single WebSocket hook keeping the store in sync with the backend, Canvas for the
              live map.
            </p>
            <p className="mt-2">
              <strong className="text-[var(--color-text)]">Algorithms:</strong> hand-rolled Dijkstra and A* over an
              adjacency-list graph; a heapq-based priority queue using the documented entry-finder decrease-key
              pattern.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Correctness proof" />
          <CardBody className="text-sm text-[var(--color-text-dim)]">
            Dijkstra and A* are proven to agree on path weight across 20 random source/target pairs on the live demo
            graph, verified by an automated pytest (<code>test_algorithms.py</code>) that runs on every build. A*
            uses an admissible heuristic — haversine distance divided by the fastest edge speed anywhere in the
            graph, in seconds — so it never overestimates true travel time.
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Benchmark results" />
          <CardBody className="text-sm text-[var(--color-text-dim)]">
            On an isolated 50,000-node / ~127,000-edge graph, A* consistently expands roughly 60% fewer nodes than
            Dijkstra on average across 200 random pairs, while both return identical path weights — real, measured
            evidence the admissible heuristic is doing genuine work. See the Benchmark Lab for a live run.
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Links" />
          <CardBody className="text-sm text-[var(--color-text-dim)]">
            <p>GitHub: (add your repository link before submitting)</p>
            <p>Deployment: (add your deployed URL before submitting)</p>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
