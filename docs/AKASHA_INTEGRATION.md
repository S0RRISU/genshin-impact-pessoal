# Akasha System — integração pública opcional

## Verificação executada

Em 02/12/2026 foi feita uma única consulta pública `GET https://akasha.cv/api/getCalculationsForUser/900000001`, sem cookies, tokens, origem simulada ou cabeçalhos de autenticação. O servidor respondeu **HTTP 403**, `text/html`, corpo não JSON. Não foi inferida a causa. A aplicação não considera essa resposta como perfil sem ranking: registra `temporarily_unavailable`, conserva qualquer snapshot válido anterior e não exibe os dados da resposta bloqueada.

O README do wrapper [Quantum-Pi/AkashaSystem.js](https://github.com/Quantum-Pi/AkashaSystem.js) mostra o endpoint consolidado `getCalculationsForUser(uid)` e um envelope com `data[]`, `calculations.fit.ranking` e `outOf`. O mesmo README avisa que a API Akasha.cv não se destina a uso público, pode mudar e que seu OpenAPI é gerado a partir de HAR incompleto. Assim, o schema implementado é deliberadamente estrito e documentado como contrato comunitário provisório, não oficial. A conexão real permanece indisponível enquanto o servidor responder 403 ou o navegador não conseguir acessar o endpoint.

## Schema aceito

- Raiz: array ou objeto com `data: []`.
- Entrada de personagem: `characterId` ou `avatarId` numérico positivo e `calculations` opcional.
- Cada chave de `calculations` é tratada como variante/fallback de nome da tabela. Campos aceitos: `ranking`, `outOf`, `leaderboardName`, `leaderboard`, `category`, `variant`, `leaderboardVariant` e `topPercent`/`top_percent`.
- Associação com personagem local é exclusivamente por ID numérico. Nome de personagem nunca é usado para casar.
- `ranking / outOf` é exibido como **posição**. Não é convertido em Top %. Top % somente aparece quando há um campo Top explícito, numérico e entre 0 e 100; não se infere fórmula de percentil.
- Uma resposta válida sem tabelas calculadas fica `unranked`. HTML de bloqueio, JSON inválido e schema incompatível não são aceitos como esse estado.

## Cache e isolamento

- Cache persistido em `workspace.dataByUid[uid].akasha`, completamente separado dos campos `enka`, `hoyolab` e `wishes`.
- TTL configurável em `AKASHA_CACHE_TTL_MS` (6 horas) para sucesso e falha; consulta manual passa `force: true` e ignora o TTL.
- Chamadas simultâneas para o mesmo UID reutilizam a mesma Promise; UIDs diferentes não compartilham cache nem requisição.
- Uma falha atualiza somente `lastAttemptAt`, estado e motivo. `snapshot` válido anterior permanece disponível e é marcado como desatualizado na interface.
- A ação Akasha não participa de `Atualizar Tudo` e não altera histórico/status de sincronização das demais fontes.

Sem requisições automáticas ao abrir o app. O botão da aba Rankings faz um GET único por UID. O wrapper é não oficial e o serviço pode mudar sem aviso; 403, 429, 5xx e timeout são temporariamente indisponíveis, outras falhas de rede/contrato são erro.
