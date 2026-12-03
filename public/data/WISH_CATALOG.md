# Catálogo e estatísticas de desejos

O nome mostrado é resolvido pela ordem: nome legível já presente no registro, correspondência exata no catálogo local, ID original. O `itemId`, `gachaType`, horário, identidade e demais campos persistidos nunca são reescritos pela camada de apresentação.

O catálogo local pt-BR do Enka confirma os nomes das armas abaixo; os IDs são correspondências exatas do catálogo comunitário de itens:

- `Pacifista` (`Debate Club`): ID `12305`; aliases exatos `debate_club` e `debateclub`. Nome pt-BR confirmado pela [página em português da arma](https://genshin-impact.fandom.com/pt-br/wiki/Pacifista); ID e raridade pela [base Honey Hunter](https://gensh.honeyhunterworld.com/i_n12305/?lang=EN&ver=7_0_0).
- `Prenúncio do Alvorecer` (`Harbinger of Dawn`): ID `11302`; aliases `harbinger_of_dawn` e `harbingerofdawn`. O nome pt-BR consta no catálogo local `public/data/enka/loc.json`; o ID está registrado no [catálogo comunitário de IDs de armas](https://gist.github.com/exzork/0c5ab10f35f6aa718735380d8ce585db).
- `Estilingue` (`Slingshot`): ID `15304`; alias `slingshot`. O nome pt-BR consta no catálogo local `public/data/enka/loc.json`; o ID consta no [catálogo de armas de Genshin](https://yusatsunao.github.io/GSHN-Sandbox/weapon) e a tradução pt-BR no [catálogo comunitário em português](https://genshin-impact.fandom.com/pt-br/wiki/M%C3%B3dulo%3ACard/weapons/Draft).

Não há ícones locais de armas de desejo identificados até agora, então a UI não exibe ícones ausentes.

IDs sem correspondência aparecem como vieram no registro; não se estima raridade ou tipo. A raridade do registro tem precedência sobre catálogo. O catálogo é intencionalmente pequeno até a instalação de um snapshot local verificável e identificado por revisão.

## Pity

- As faixas são separadas pela categoria fornecida pela importação e pelo código bruto `gachaType`; por isso, `301` e `400` ficam separados. O SORRISU não presume compartilhamento de pity.
- Cada faixa é ordenada por horário de desejo e o pity mostrado é o número de registros posteriores ao item mais recente com raridade confirmada de 5★ ou 4★, respectivamente.
- Um registro sem raridade após o último marco torna o pity daquela raridade indisponível. Timestamp inválido em qualquer registro da faixa também torna ambos indisponíveis, pois não é possível ordenar com segurança.
- Contagens, listas 4★/5★ e totais por faixa usam apenas raridade do registro ou correspondência exata do catálogo. Ausência de um marco confirmado resulta em `Indisponível`.
- Os totais não são o pity atual. Não se infere 50/50, garantia, banner individual, nem distribuição oficial de odds.
