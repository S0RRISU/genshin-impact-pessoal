# ✦ Teyvat Nexus

**Plataforma pessoal integrada para gerenciamento de conta, vitrine de personagens, análise de builds, rankings, exploração, metas e histórico de desejos de *Genshin Impact*.**

Desenvolvido em **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS** e **Supabase** (Auth + PostgreSQL com RLS + criptografia AES-256-GCM no servidor).

---

## ✨ Principais Recursos

- **Visão Geral Dinâmica (`Overview`)**
  - Banner *Hero* interativo com carrossel de personagens integrado ao fundo, indicadores de **Resina Real**, **Abismo Espiral**, **Teatro/Confronto** e **Conquistas**, além de resumo das regiões, metas e desejos.
- **Galeria de Personagens com Molduras Metálicas & Auras Elementais (`Showcase`)**
  - Molduras com cantos curvados para dentro (**Dourada metálica para 5★** e **Prata metálica para 4★**), ícones oficiais dos 7 elementos, brilho holográfico periódico e **auras elementais em tempo real** ao passar o cursor, além da troca imediata do cenário de fundo pela região do personagem.
- **Ficha Panorâmica Interativa & Gráfico Radar Duplo (`BuildCardStudio` + `RadarChart`)**
  - Exibição unificada com arte full-bleed, constelações (`C1–C6`), talentos com coroa, arma, atributos finais, bônus de conjunto e os 5 artefatos equipados com inspeção interativa ao passar o cursor.
  - **Gráfico Radar de 7 eixos (`Vida`, `ATQ`, `DEF`, `Taxa`, `Dano`, `Recarga`, `Prof.`)** comparando a **Sua Build** com a **Meta Ideal** calibrada pelo arquétipo real de cada personagem (Escala por Vida, Escala por Defesa, DPS ATQ & Crítico, Reação/Proficiência ou Suporte/Recarga).
- **Rankings da Conta & Simulador de Artefatos (`Rankings`)**
  - Classificação completa do elenco por Pontuação Crítica (CV) e foco, com card panorâmico de ranking, destaque da peça com maior margem de melhoria e simulador de CV/RV em tempo real.
- **Sincronização Completa & Nuvem Criptografada (`Supabase` + `HoYoLAB` + `Enka`)**
  - Suporte a **UID público**, **importação JSON** e **cookies HoYoLAB** puxando todos os personagens da conta com builds completas (artefatos, substatus, atributos e talentos), exploração detalhada e Resina em tempo real.
  - Quando logado na nuvem (Supabase Auth), os cookies são armazenados com **criptografia AES-256-GCM no servidor** na tabela `public.hoyolab_credentials` (protegida por **Row-Level Security** por usuário) para sincronização automática entre dispositivos.
- **Exploração, Desejos, Metas & Estúdio de Temas/RGB**
  - Progresso detalhado de todas as regiões, Estátuas dos Sete, oferendas e reputação tribal; contador de Pity por banner; planejamento de metas e pré-farm; modo Claro/Noturno, temas rápidos, seletor RGB e controle de animações elementais interativas com o mouse.

---

## 🛠️ Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript |
| **Estilização & UI** | Tailwind CSS, Lucide Icons, HTML5 Canvas 2D |
| **Banco & Auth** | Supabase (PostgreSQL, Row-Level Security, Auth) |
| **Segurança** | Criptografia `AES-256-GCM` server-side para credenciais de sessão |
| **APIs Integradas** | Enka.Network Public Showcase API & HoYoLAB Battle Chronicle API |

---

## 📂 Estrutura do Projeto

```text
src/
├── app/
│   ├── api/
│   │   ├── uid/route.ts           # Consulta pública de vitrine via UID
│   │   ├── hoyolab/route.ts       # Sincronização direta via sessão HoYoLAB
│   │   └── hoyolab-sync/route.ts  # Armazenamento AES-256-GCM + auto-sync Supabase
│   ├── globals.css                # Design system, temas Claro/Noturno e animações
│   ├── layout.tsx                 # Layout raiz e fontes
│   └── page.tsx                   # Orquestrador principal e estado persistido
├── components/
│   ├── AmbientCanvas.tsx          # Motor interativo de partículas dos 7 elementos
│   ├── BuildCardStudio.tsx        # Card panorâmico interativo de personagem/ranking
│   ├── CardElementAura.tsx        # Auras elementais em tempo real nos cards
│   ├── ElementIcon.tsx            # Ícones oficiais dos 7 elementos
│   ├── OverviewView.tsx           # Visão Geral e Hero Banner
│   ├── ShowcaseView.tsx           # Galeria 5★/4★ e Ficha Detalhada
│   ├── RankingsView.tsx           # Rankings da conta e simulador de artefatos
│   ├── ExplorationView.tsx        # Progresso de regiões, estátuas e oferendas
│   ├── GoalsView.tsx              # Metas de constelações, armas e pré-farm
│   ├── WishesView.tsx             # Contador de desejos e Pity
│   ├── AccountView.tsx            # Login Supabase, nuvem e preferências
│   ├── SyncModal.tsx              # Central de sincronização (UID, Cookies, JSON)
│   └── ThemeStudioDrawer.tsx      # Estúdio de Temas, RGB e Papel de Parede
├── lib/
│   ├── assets.ts                  # Atmosferas regionais e paletas elementais
│   ├── cv.ts                      # Cálculo de CV, tiers e perfis ideais do Radar
│   ├── hoyolab-server.ts          # Criptografia AES-256-GCM e parser HoYoLAB
│   ├── enka-parser.ts             # Parser de vitrine e artefatos
│   ├── supabase.ts                # Cliente Supabase
│   └── supabase-cloud.ts          # Hidratação de dados na nuvem
└── types/
    └── nexus.ts                   # Tipagens TypeScript da aplicação
```

---

## 🚀 Como Executar Localmente

### 1. Instalar dependências
```bash
npm install
```

### 2. Configurar variáveis de ambiente
Crie um arquivo `.env.local` na raiz do projeto (nunca envie este arquivo ao Git):

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua_chave_publica_supabase
HOYOLAB_CRYPTO_KEY=chave_hex_64_caracteres_gerada_aleatoriamente
```

### 3. Rodar em desenvolvimento ou produção
```bash
# Desenvolvimento
npm run dev

# Validação de tipos + Build de produção
npm run typecheck
npm run build
npm run start
```

Acesse `http://localhost:3000`.

---

## 🔒 Segurança

- `.env.local` está listado no `.gitignore` e nunca deve ser versionado.
- Credenciais de sincronização nunca são expostas no cliente e são cifradas com `AES-256-GCM` no servidor antes de serem persistidas no Supabase com políticas RLS restritas a `auth.uid() = user_id`.
