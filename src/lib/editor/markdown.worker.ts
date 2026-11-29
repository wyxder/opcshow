import { markdownToSections } from './md-to-sections'
self.onmessage = (event) => {
  const { id, markdown, existing } = event.data
  try { self.postMessage({ id, result: markdownToSections(markdown, { existing }) }) }
  catch (error) { self.postMessage({ id, error: (error as Error).message }) }
}
