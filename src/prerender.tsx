import { renderToString } from 'react-dom/server'
import App from './App'

// Hash navigation and local time are resolved in effects so that the first
// client render matches this document, including on a shared map URL.
export function render() {
  return renderToString(<App />)
}
