# Segurança do SORRISU Local Bridge

## Cofre de credenciais

- O único backend aceito é `keyring.backends.Windows.WinVaultKeyring`; qualquer outro backend interrompe a operação.
- Antes de usar o cofre, o Bridge define `backend.persist = "local machine"`.
- O autoteste usa um valor aleatório efêmero, lê a entrada diretamente do Windows Credential Manager, confere `CRED_PERSIST_LOCAL_MACHINE` e o valor, apaga a entrada e confirma a exclusão.
- Se qualquer passo falhar, o cofre fica não verificado e a API não informa health `ok` nem atende operações de conta.
- Os cookies `ltuid_v2` e `ltoken_v2` usam o serviço `sorrisu-hoyolab-bridge` e um accountKey UUIDv4 aleatório. Nunca são gravados em JSON, `.env`, SQLite, logs ou localStorage.
- Não existe endpoint HTTP de cadastro de credenciais. O cadastro local usa `getpass` e não aceita cookies em argumentos.
- UIDs adicionais podem ser associados pela CLI `add-uid`; essa operação modifica apenas metadados validados e nunca recebe credenciais.

## Limites HTTP

- Uvicorn faz bind somente em `127.0.0.1:8765`.
- Host permitido: `127.0.0.1:8765` ou `localhost:8765`. Isso rejeita hostnames externos usados em DNS rebinding.
- Origins permitidas: os dois endereços de desenvolvimento do Vite e, opcionalmente, uma origem exata em `SORRISU_ALLOWED_ORIGIN`.
- CORS não usa wildcard nem `Access-Control-Allow-Credentials`.
- POST/DELETE exigem origin permitida, header `X-Sorrisu-Bridge: 1` e JSON. O header é uma defesa complementar, não autenticação.
- O middleware não emite cabeçalhos PNA obsoletos.
- Logs de acesso do Uvicorn são desativados. Logs de sincronização registram apenas classe genérica de falha, nunca cookies, headers, URL completa ou mensagens do upstream.

## Dados locais e remoção

`accounts.json` contém somente rótulos, accountKeys, UIDs, região, apelidos e data de criação. A gravação usa arquivo temporário de metadados no mesmo diretório e `os.replace`; nenhum segredo é incluído nesse fluxo.

Remover a conta apaga as duas entradas do Windows Credential Manager e seus metadados locais. Isso não revoga a sessão remota HoYoLAB; para isso, encerre-a pelos controles oficiais da conta.

## Testes e limitações

Os testes comuns usam mocks e valores descartáveis. O teste de integração Windows usa somente uma credencial canário aleatória, que deve ser removida e verificada pelo próprio teste. O serviço depende do formato e disponibilidade da API comunitária do `genshin.py`; erros são sanitizados e não transformam uma resposta parcial em dados completos.

O Bridge é restrito a loopback e não foi conectado ao frontend nesta etapa. Não o exponha à LAN nem faça proxy por endereço público.
