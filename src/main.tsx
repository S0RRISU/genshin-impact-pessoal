import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppRenderGuard, StartupFailure } from './components/AppStartupBoundary'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  document.body.innerHTML = '<main class="startup-failure"><section><h1>Não foi possível iniciar o TEYVAT NEXUS</h1><p>O elemento raiz da aplicação não foi encontrado.</p></section></main>'
} else {
  const root = createRoot(rootElement)
  void import('./App.tsx').then(({ default: App }) => {
    root.render(
      <StrictMode>
        <AppRenderGuard>
          <App />
        </AppRenderGuard>
      </StrictMode>,
    )
  }).catch(() => {
    root.render(<StartupFailure />)
  })
}
