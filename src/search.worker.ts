import { createIndex } from './engine.ts'
let run: ReturnType<typeof createIndex>
self.onmessage = (e) => {
  if (e.data.catalog) run = createIndex(e.data.catalog)
  else self.postMessage({ id: e.data.id, ...run(e.data.filters) })
}
