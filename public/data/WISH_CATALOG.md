# Catálogo e estatísticas de desejos

O nome mostrado é resolvido pela ordem: nome legível já presente no registro, correspondência exata no catálogo local, ID original. O `itemId`, `gachaType`, horário, identidade e demais campos persistidos nunca são reescritos pela camada de apresentação.

O catálogo inicial contém somente a arma `Pacifista` (`Debate Club`), conhecida pelo ID numérico `12305` e pelos aliases exatos `debate_club`/`debateclub`. A tradução pt-BR é confirmada pela [página em português da arma](https://genshin-impact.fandom.com/pt-br/wiki/Pacifista); o ID e a raridade 3★ são confirmados pela [base comunitária Honey Hunter](https://gensh.honeyhunterworld.com/i_n12305/?lang=EN&ver=7_0_0). Não há ícone local de arma de desejo identificado até agora, então a UI não exibe ícone ausente.

IDs sem correspondência aparecem como vieram no registro; não se estima raridade ou tipo. A raridade do registro tem precedência sobre catálogo. O catálogo é intencionalmente pequeno até a instalação de um snapshot local verificável e identificado por revisão.

## Pity

- As faixas são separadas pela categoria fornecida pela importação e pelo código bruto `gachaType`; por isso, `301` e `400` ficam separados. O SORRISU não presume compartilhamento de pity.
- Cada faixa é ordenada por horário de desejo e o pity mostrado é o número de registros posteriores ao item mais recente com raridade confirmada de 5★ ou 4★, respectivamente.
- Um registro sem raridade após o último marco torna o pity daquela raridade indisponível. Timestamp inválido em qualquer registro da faixa também torna ambos indisponíveis, pois não é possível ordenar com segurança.
- Contagens, listas 4★/5★ e totais por faixa usam apenas raridade do registro ou correspondência exata do catálogo. Ausência de um marco confirmado resulta em `Indisponível`.
- Os totais não são o pity atual. Não se infere 50/50, garantia, banner individual, nem distribuição oficial de odds.
