import { Component } from 'react'
import type { ReactNode } from 'react'

type GuardState = { failed: boolean }

export class AppRenderGuard extends Component<{ children: ReactNode }, GuardState> {
  state: GuardState = { failed: false }

  static getDerivedStateFromError(): GuardState {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <StartupFailure /> : this.props.children
  }
}

export function StartupFailure() {
  return <main className="startup-failure" role="alert">
    <section>
      <span aria-hidden="true">✦</span>
      <h1>Não foi possível abrir o TEYVAT NEXUS</h1>
      <p>O modo local e os dados salvos não foram alterados. Recarregue a página para tentar novamente.</p>
      <button type="button" onClick={() => window.location.reload()}>Recarregar aplicação</button>
    </section>
  </main>
}
