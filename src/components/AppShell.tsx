import type { ReactNode } from 'react'
import './Nexus.css'

export type AppSection = 'Visão Geral' | 'Personagens' | 'Armas' | 'Artefatos' | 'Rankings' | 'Desejos' | 'Histórico' | 'Exploração' | 'Equipe' | 'Central de Ferramentas' | 'Minha Jornada' | 'Configurações'

const groups: { title: string; items: { label: AppSection; icon: string }[] }[] = [
  { title: 'Principal', items: [
    { label: 'Visão Geral', icon: '⌂' }, { label: 'Personagens', icon: '♙' },
    { label: 'Rankings', icon: '♜' }, { label: 'Desejos', icon: '✧' },
    { label: 'Histórico', icon: '◷' }, { label: 'Exploração', icon: '⌖' }, { label: 'Equipe', icon: '♧' },
  ] },
  { title: 'Arsenal', items: [{ label: 'Armas', icon: '⚔' }, { label: 'Artefatos', icon: '❖' }] },
  { title: 'Extras', items: [{ label: 'Central de Ferramentas', icon: '✣' }, { label: 'Minha Jornada', icon: '➤' }] },
]

export function AppShell({ section, onNavigate, header, children }: {
  section: AppSection
  onNavigate: (section: AppSection) => void
  header: ReactNode
  children: ReactNode
}) {
  return <div className="nexus-shell">
    <aside className="nexus-sidebar">
      <a className="nexus-brand" href="#inicio" onClick={(event) => { event.preventDefault(); onNavigate('Visão Geral') }} aria-label="TEYVAT NEXUS — Início">
        <img className="nexus-brand-mark" src="/teyvat-nexus-mark.svg" alt="" /><b>TEYVAT<br />NEXUS</b><small>GENSHIN ACCOUNT CENTER</small>
      </a>
      <nav aria-label="Navegação principal">
        {groups.map((group) => <div className="nexus-nav-group" key={group.title}><span className="nexus-nav-heading">{group.title}</span>{group.items.map((item) => <button key={item.label} type="button" className={`nexus-nav-link${section === item.label ? ' active' : ''}`} aria-current={section === item.label ? 'page' : undefined} onClick={() => onNavigate(item.label)}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}</div>)}
      </nav>
      <button type="button" className={`nexus-nav-link nexus-settings-link${section === 'Configurações' ? ' active' : ''}`} aria-current={section === 'Configurações' ? 'page' : undefined} onClick={() => onNavigate('Configurações')}><span aria-hidden="true">⚙</span>Configurações</button>
      <p className="nexus-sidebar-slogan">Your Journey.<br />Your Archive.</p>
    </aside>
    <div className="nexus-main-column">{header}<div className="nexus-page-frame">{children}<footer className="nexus-footer"><span>✧ TEYVAT NEXUS</span><span>Your Journey. Your Archive.</span><span>Genshin Impact · Arquivo pessoal</span></footer></div></div>
  </div>
}
