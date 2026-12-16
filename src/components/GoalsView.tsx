'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Flame, Plus, Sparkles, Target, Trash2, Zap } from 'lucide-react';
import { ElementIcon } from '@/components/ElementIcon';
import { ELEMENT_THEME } from '@/lib/assets';
import { evaluateBuild } from '@/lib/cv';
import type { CharacterBuild, CharacterGoal, ElementType } from '@/types/nexus';

interface GoalsViewProps {
  goals: CharacterGoal[];
  characters: CharacterBuild[];
  onAddGoal: (goal: CharacterGoal) => void;
  onDeleteGoal: (id: string) => void;
  onUpdateMaterial: (goalId: string, matId: string, delta: number) => void;
}

export function GoalsView({
  goals,
  characters,
  onAddGoal,
  onDeleteGoal,
  onUpdateMaterial
}: GoalsViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [selectedOwnedId, setSelectedOwnedId] = useState<string>('');
  const [charName, setCharName] = useState('');
  const [element, setElement] = useState<ElementType>('Hydro');
  const [isUpcoming, setIsUpcoming] = useState(false);
  const [targetConst, setTargetConst] = useState(2);
  const [targetWeapon, setTargetWeapon] = useState('Arma Assinatura');
  const [wantSig, setWantSig] = useState(true);
  const [targetCr, setTargetCr] = useState(75);
  const [targetCd, setTargetCd] = useState(220);
  const [targetEr, setTargetEr] = useState(160);
  const [notes, setNotes] = useState('');

  const sortedCharacters = [...characters].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR')
  );

  // Sugestões inteligentes 2.0 baseadas nas builds reais da conta
  const smartSuggestions = useMemo(() => {
    const existingIds = new Set(goals.map((g) => g.characterId.toLowerCase()));
    const existingNames = new Set(goals.map((g) => g.characterName.toLowerCase()));

    return characters
      .filter(
        (c) =>
          !existingIds.has(c.id.toLowerCase()) &&
          !existingNames.has(c.name.toLowerCase())
      )
      .map((c) => {
        const ev = evaluateBuild(c);
        const lowTalents = c.talents ? Math.min(...c.talents) < 8 : false;
        const priority =
          (c.rarity === 5 ? 25 : 10) +
          (ev.idealScore > 0 ? 100 - ev.idealScore : 45) +
          (lowTalents ? 15 : 0);
        return { ch: c, ev, priority, lowTalents };
      })
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 4);
  }, [characters, goals]);

  const handleQuickCreateFromSuggestion = (ch: CharacterBuild) => {
    const ev = evaluateBuild(ch);
    const targets = ev.idealBuild.targets;
    const now = Date.now();
    onAddGoal({
      id: `goal_${now}`,
      characterId: ch.id,
      characterName: ch.name,
      element: ch.element,
      isUpcoming: false,
      targetConstellation: Math.min(6, ch.constellation + 1),
      targetWeapon: ch.weapon.name || 'Arma Assinatura',
      wantSignatureWeapon: false,
      targetTalents: [8, 9, 10],
      targetCritRate: Math.round(targets.critRate ?? 70),
      targetCritDmg: Math.round(targets.critDmg ?? 180),
      targetEr: Math.round(targets.er ?? 140),
      notes: `Meta inteligente 2.0 (${ev.idealBuild.roleLabel} · atual ${ev.idealScore}% Ideal).`,
      materials: [
        { id: `m1_${now}`, name: 'Material de Chefe', have: ch.level >= 80 ? 46 : 0, need: 46, category: 'chefe' },
        { id: `m2_${now}`, name: 'Livros de Talento', have: 0, need: 114, category: 'livro' },
        { id: `m3_${now}`, name: 'Chefe Semanal', have: 0, need: 18, category: 'semanal' },
        { id: `m4_${now}`, name: 'Especialidade Local', have: ch.level >= 80 ? 168 : 0, need: 168, category: 'local' }
      ]
    });
  };

  const handleSelectOwnedChar = (id: string) => {
    setSelectedOwnedId(id);
    if (id === '__future__') {
      setIsUpcoming(true);
      setCharName('');
      return;
    }
    const found = characters.find((c) => c.id === id);
    if (found) {
      setIsUpcoming(false);
      setCharName(found.name);
      setElement(found.element);
      setTargetConst(Math.min(6, found.constellation + 1));
      setTargetWeapon(found.weapon.name || 'Arma Assinatura');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const chosenOwned =
      selectedOwnedId && selectedOwnedId !== '__future__'
        ? characters.find((c) => c.id === selectedOwnedId)
        : undefined;
    const cleanName = (chosenOwned?.name || charName).trim();
    if (!cleanName) return;
    const newGoal: CharacterGoal = {
      id: `goal_${Date.now()}`,
      characterId: chosenOwned?.id || cleanName.toLowerCase().replace(/\s+/g, '-'),
      characterName: cleanName,
      element: chosenOwned?.element || element,
      isUpcoming,
      bannerEta: isUpcoming ? 'Banner Futuro' : undefined,
      targetConstellation: targetConst,
      targetWeapon: targetWeapon.trim() || 'Arma Assinatura',
      wantSignatureWeapon: wantSig,
      targetTalents: [8, 10, 10],
      targetCritRate: targetCr,
      targetCritDmg: targetCd,
      targetEr,
      notes: notes.trim() || 'Meta personalizada de build e banner.',
      materials: [
        { id: `m1_${Date.now()}`, name: 'Material de Chefe', have: 0, need: 46, category: 'chefe' },
        { id: `m2_${Date.now()}`, name: 'Livros de Talento', have: 0, need: 114, category: 'livro' },
        { id: `m3_${Date.now()}`, name: 'Chefe Semanal', have: 0, need: 18, category: 'semanal' },
        { id: `m4_${Date.now()}`, name: 'Especialidade Local', have: 0, need: 168, category: 'local' }
      ]
    };
    onAddGoal(newGoal);
    setSelectedOwnedId('');
    setCharName('');
    setNotes('');
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">
            Metas de Personagens &amp; Pré-Farm
          </h2>
          <p className="text-xs text-slate-400">
            Defina constelação, arma assinatura, atributos-alvo e acompanhe materiais para personagens atuais ou futuros.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          Nova Meta de Personagem
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="nexus-glass grid grid-cols-1 gap-3 rounded-2xl p-4 md:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Personagem ({sortedCharacters.length} na conta)
            </label>
            <select
              value={selectedOwnedId}
              onChange={(e) => handleSelectOwnedChar(e.target.value)}
              required
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            >
              <option value="">Selecione um personagem...</option>
              {sortedCharacters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name} ({ch.element} · Nv.{ch.level} · C{ch.constellation})
                </option>
              ))}
              <option value="__future__">+ Personagem futuro (ainda não possuo)</option>
            </select>
            {selectedOwnedId === '__future__' && (
              <input
                type="text"
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                placeholder="Nome do personagem futuro..."
                required
                className="mt-2 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
              />
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Elemento</label>
            <select
              value={element}
              onChange={(e) => setElement(e.target.value as ElementType)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            >
              {Object.keys(ELEMENT_THEME).map((el) => (
                <option key={el} value={el}>
                  {el}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Constelação Alvo (C0–C6)
            </label>
            <input
              type="number"
              min={0}
              max={6}
              value={targetConst}
              onChange={(e) => setTargetConst(Number(e.target.value))}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Arma Alvo</label>
            <input
              type="text"
              value={targetWeapon}
              onChange={(e) => setTargetWeapon(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Taxa Alvo (%)</label>
            <input
              type="number"
              value={targetCr}
              onChange={(e) => setTargetCr(Number(e.target.value))}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Dano Crít. Alvo (%)</label>
            <input
              type="number"
              value={targetCd}
              onChange={(e) => setTargetCd(Number(e.target.value))}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Recarga Alvo (%)</label>
            <input
              type="number"
              value={targetEr}
              onChange={(e) => setTargetEr(Number(e.target.value))}
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex flex-col justify-end gap-2 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={wantSig}
                onChange={(e) => setWantSig(e.target.checked)}
                className="accent-sky-400"
              />
              Incluir arma assinatura na meta
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isUpcoming}
                onChange={(e) => setIsUpcoming(e.target.checked)}
                className="accent-amber-400"
              />
              Personagem futuro (pré-farm)
            </label>
          </div>

          <div className="md:col-span-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observação estratégica (ex: guardar 180 tiros, usar Selo da Insulação...)"
              className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Salvar Meta
            </button>
          </div>
        </form>
      )}

      {/* Sugestões Inteligentes 2.0 baseadas na sua conta */}
      {smartSuggestions.length > 0 && !showForm && (
        <section className="nexus-glass rounded-2xl p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-300" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Sugestões Inteligentes 2.0
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              Crie uma meta calibrada em 1 clique a partir das suas builds
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {smartSuggestions.map(({ ch, ev, lowTalents }) => {
              const el = ELEMENT_THEME[ch.element];
              return (
                <div
                  key={ch.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/10 bg-black/25 p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={ch.avatarUrl}
                      alt={ch.name}
                      className="h-10 w-10 shrink-0 rounded-full border-2 object-cover"
                      style={{ borderColor: el.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-white">
                          {ch.name}
                        </span>
                        <ElementIcon element={ch.element} className="h-3 w-3 shrink-0" color={el.color} />
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {ev.idealScore > 0 ? `${ev.idealScore}% Ideal` : `Nv.${ch.level}`}
                        {lowTalents ? ' · Subir talentos' : ` · ${ev.idealBuild.roleLabel}`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickCreateFromSuggestion(ch)}
                    className="flex w-full items-center justify-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/15 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Criar Meta
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Estado vazio elegante alinhado à paleta dourada */}
      {goals.length === 0 && !showForm && (
        <div className="nexus-celestial-card flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-amber-400/10 text-amber-300">
            <Target className="h-7 w-7" />
          </div>
          <h3 className="font-display text-lg font-bold text-white">
            Nenhuma meta definida ainda
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
            Planeje constelações, armas assinatura, taxas críticas alvo e checklist de materiais de pré-farm para seus personagens atuais ou futuros.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-5 flex items-center gap-2 rounded-xl border border-amber-300/50 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-amber-500/25 px-5 py-2.5 text-xs font-bold text-amber-200 transition hover:brightness-115"
          >
            <Plus className="h-4 w-4" />
            Criar Primeira Meta
          </button>
        </div>
      )}

      {/* Lista de Cards de Metas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {goals.map((goal) => {
          const owned = characters.find(
            (c) =>
              c.id.toLowerCase() === goal.characterId.toLowerCase() ||
              c.name.toLowerCase() === goal.characterName.toLowerCase()
          );
          const el = ELEMENT_THEME[goal.element];
          const currentConst = owned ? owned.constellation : -1;
          const missingConsts =
            currentConst >= 0
              ? Math.max(0, goal.targetConstellation - currentConst)
              : goal.targetConstellation + 1;

          const hasWeapon = owned
            ? !goal.wantSignatureWeapon ||
              owned.weapon.name
                .toLowerCase()
                .includes(goal.targetWeapon.toLowerCase().split(' ')[0])
            : !goal.wantSignatureWeapon;

          const estWishes = missingConsts * 90 + (hasWeapon ? 0 : 65);

          // Calculadora de progresso e Resina estimada 2.0
          const totalNeed = goal.materials.reduce((acc, m) => acc + m.need, 0);
          const totalHave = goal.materials.reduce((acc, m) => acc + Math.min(m.have, m.need), 0);
          const progressPct = totalNeed > 0 ? Math.round((totalHave / totalNeed) * 100) : 100;
          const estResin = goal.materials.reduce((acc, m) => {
            const rem = Math.max(0, m.need - m.have);
            if (rem === 0) return acc;
            if (m.category === 'chefe') return acc + Math.ceil(rem / 2.5) * 40;
            if (m.category === 'livro') return acc + Math.ceil(rem / 2.2) * 20;
            if (m.category === 'semanal') return acc + Math.ceil(rem / 2) * 30;
            return acc;
          }, 0);
          const estDays = estResin > 0 ? Math.ceil(estResin / 180) : 0;

          return (
            <article
              key={goal.id}
              className="nexus-glass flex flex-col justify-between rounded-2xl p-4"
            >
              <div>
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {owned?.avatarUrl ? (
                      <img
                        src={owned.avatarUrl}
                        alt={goal.characterName}
                        className="h-11 w-11 shrink-0 rounded-xl border-2 object-cover"
                        style={{ borderColor: el.color }}
                      />
                    ) : (
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-sm font-bold"
                        style={{
                          borderColor: el.color,
                          backgroundColor: el.glow,
                          color: '#fff'
                        }}
                      >
                        {goal.characterName.charAt(0)}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          {goal.characterName}
                        </h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${el.badgeClass}`}
                        >
                          {goal.element}
                        </span>
                        {goal.isUpcoming && (
                          <span className="flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                            <Sparkles className="h-3 w-3" />
                            Próximo Banner
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">{goal.notes}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteGoal(goal.id)}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    title="Remover meta"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Comparativo Atual vs Meta */}
                <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                  <div>
                    <span className="text-slate-400">Estado na Conta</span>
                    <div className="mt-0.5 font-semibold text-white">
                      {owned
                        ? `C${owned.constellation} · ${owned.weapon.name}`
                        : 'Ainda não obtido'}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Sua Meta Definida</span>
                    <div className="mt-0.5 flex items-center gap-1 font-semibold text-sky-300">
                      <Target className="h-3.5 w-3.5" />
                      C{goal.targetConstellation}
                      {goal.wantSignatureWeapon ? ` + ${goal.targetWeapon}` : ''}
                    </div>
                  </div>
                </div>

                {/* Alvos de Build */}
                <div className="mb-3 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                    Taxa: <strong className="text-white">{goal.targetCritRate}%</strong>
                    {owned?.stats && (
                      <span className="ml-1 text-slate-400">
                        (atual {owned.stats.critRate}%)
                      </span>
                    )}
                  </span>
                  <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                    Dano: <strong className="text-white">{goal.targetCritDmg}%</strong>
                    {owned?.stats && (
                      <span className="ml-1 text-slate-400">
                        (atual {owned.stats.critDmg}%)
                      </span>
                    )}
                  </span>
                  <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-300">
                    Recarga: <strong className="text-white">{goal.targetEr}%</strong>
                    {owned?.stats && (
                      <span className="ml-1 text-slate-400">
                        (atual {owned.stats.er}%)
                      </span>
                    )}
                  </span>
                </div>

                {/* Checklist Interativo de Materiais */}
                <div className="grid grid-cols-2 gap-2">
                  {goal.materials.map((mat) => {
                    const complete = mat.have >= mat.need;
                    return (
                      <div
                        key={mat.id}
                        className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs ${
                          complete
                            ? 'border-emerald-400/40 bg-emerald-500/10'
                            : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-medium text-slate-200">
                            {mat.name}
                          </div>
                          <div
                            className={`font-mono text-[11px] ${
                              complete ? 'text-emerald-300' : 'text-amber-200'
                            }`}
                          >
                            {complete && <CheckCircle2 className="mr-1 inline h-3 w-3" />}
                            {mat.have}/{mat.need}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => onUpdateMaterial(goal.id, mat.id, -5)}
                            className="h-6 w-6 rounded border border-white/15 bg-black/40 text-xs hover:bg-white/10"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateMaterial(goal.id, mat.id, 5)}
                            className="h-6 w-6 rounded border border-white/15 bg-black/40 text-xs hover:bg-white/10"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5 text-xs">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Flame className="h-3.5 w-3.5 text-amber-300" />
                    Progresso de Pré-Farm:{' '}
                    <strong className="font-mono text-white">{progressPct}%</strong>
                  </span>
                  <span className="font-mono text-amber-200">
                    {estResin > 0
                      ? `~${estResin.toLocaleString('pt-BR')} Resina (${estDays}d)`
                      : 'Materiais completos!'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${progressPct}%`,
                      background: `linear-gradient(90deg, ${el.color}, #fbbf24)`
                    }}
                  />
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-slate-400">
                    {estWishes === 0
                      ? 'Meta de constelação e arma já alcançada!'
                      : `Estimativa de desejos: ~${estWishes} tiros`}
                  </span>
                  <span className="font-mono text-sky-300">
                    Talentos {goal.targetTalents.join('/')}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
