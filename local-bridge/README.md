# SORRISU Local Bridge 1.1.0

Serviço Python local que consulta o HoYoLAB para o SORRISU. As credenciais permanecem no Windows Credential Manager; o frontend recebe somente respostas normalizadas.

## Requisitos

- Windows 10/11, Python 3.13 x64 e acesso ao Windows Credential Manager.
- `genshin.py` 1.7.32. O ambiente virtual próprio fixa esta versão.
- Não é necessário executar como administrador.

Confira o backend e a persistência antes de cadastrar contas:

```powershell
cd ".\local-bridge"
python -m venv .venv
.venv\Scripts\python.exe -m pip install -e ".[dev]"
.venv\Scripts\python.exe -m bridge.cli doctor
```

O script `start-bridge.bat` automatiza a criação do ambiente virtual, a instalação quando as dependências faltarem, o diagnóstico de segurança e a inicialização em `127.0.0.1:8765`.

Para usar sem abrir o VS Code, abra a pasta do projeto no Explorador de Arquivos e execute `local-bridge\start-bridge.bat`. A janela do terminal permanece aberta enquanto o Bridge estiver ativo; feche essa janela para encerrar o serviço. Uma segunda inicialização na mesma porta falha sem criar outro servidor.

### Inicialização opcional com o Windows

A inicialização automática é opt-in e não é instalada pelo SORRISU. Para ativá-la, crie manualmente um atalho para `local-bridge\start-bridge.bat`, abra `shell:startup` no Explorador de Arquivos e coloque o atalho nessa pasta. Remova esse atalho para desativar. A execução continua sem privilégios de administrador e usa apenas loopback.

## Cadastrar uma conta

```powershell
.venv\Scripts\python.exe -m bridge.cli add-account
```

Informe um nome local, um ou mais UIDs com região e os dois cookies quando solicitados. Os cookies são recebidos por `getpass`, sem eco e sem argumentos de linha de comando, e gravados exclusivamente no Windows Credential Manager. A CLI não oferece opção para importar cookies de arquivo.

Comandos disponíveis:

```powershell
python -m bridge.cli list-accounts
python -m bridge.cli add-uid
python -m bridge.cli test-sync
python -m bridge.cli remove-account
python -m bridge.cli doctor
python -m bridge.cli serve
```

`remove-account` apaga a credencial local e os metadados, mas não encerra a sessão remota no HoYoLAB. `list-accounts` e `test-sync` não exibem cookies.

`add-uid` associa outro UID a uma conta HoYoLAB já cadastrada sem recadastrar nem alterar cookies. O Bridge passa a confirmar a associação na próxima consulta a `/v1/accounts`.

## Metadados e API

Metadados sem credenciais ficam em `%LOCALAPPDATA%\SorrisuBridge\accounts.json`, com gravação atômica. Cookies nunca são gravados nesse arquivo.

- `GET /v1/health`
- `GET /v1/accounts`
- `POST /v1/accounts/{accountKey}/sync` com `{"uid":"..."}`
- `DELETE /v1/accounts/{accountKey}`

Cadastro de cookies só existe na CLI. O Bridge escuta em loopback, valida host/origin, não permite CORS wildcard nem credenciais CORS e exige `X-Sorrisu-Bridge: 1` e `Content-Type: application/json` nas mutações. Esse header não é uma senha.

Para uma origem de produção, copie `.env.example` para `.env` e defina `SORRISU_ALLOWED_ORIGIN` como uma única origem HTTPS exata. Não inclua caminhos, curingas ou credenciais nesse valor. Em HTTPS, o navegador também pode exigir permissão de Local Network Access para a origem do SORRISU; iniciar a consulta após um clique do usuário permite que o navegador apresente o pedido. O suporte depende da versão e das políticas do navegador. O SORRISU não desativa essas proteções.

## Testes e tipos

```powershell
.venv\Scripts\python.exe -m pip install -e ".[dev]"
.venv\Scripts\python.exe -m pytest
.venv\Scripts\python.exe -m mypy bridge
```

Os testes unitários simulam o cofre e as consultas. `tests/test_windows_integration.py` realiza uma gravação efêmera real no Credential Manager, valida `CRED_PERSIST_LOCAL_MACHINE`, compara o segredo de diagnóstico e confirma a exclusão. Não usa cookies reais.

## Integração `genshin.py`

A lógica validada do coletor em `../coletor-hoyolab/puxar_dados.py` foi reorganizada, sem alterar o arquivo original: atualizar catálogo com `genshin.utility.update_characters_any()`, criar `genshin.Client`, chamar `get_full_genshin_user(uid)` e serializar stats, exploração, personagens e Abismo. Na versão instalada 1.7.32, fornecer `uid` sem `game` falha com `No default game set`; o Bridge especifica o enum comprovado `genshin.Game.GENSHIN`. O resultado só contém campos realmente disponibilizados por `genshin.py`; dados ausentes resultam em `partial_data`.

## Etapa 2: uso com o SORRISU

O frontend mantém perfis de UID isolados no armazenamento local do navegador e associa uma conta HoYoLAB somente depois que `/v1/accounts` confirma o UID. Para associar outro UID a uma conta HoYoLAB existente, use `add-uid` pela CLI; cookies não passam pelo frontend.

Na Visão Geral, `ATUALIZAR TUDO` atualiza Enka e HoYoLAB de forma independente quando cada fonte estiver disponível. Desejos permanecem uma importação manual UIGF/Paimon.moe, deduplicada por identificador e guardada no UID escolhido. Backups locais incluem dados do workspace, sem credenciais. Chaves locais legadas são preservadas durante a migração.

O build e os testes automatizados validam os contratos e a segurança do serviço. A comunicação a partir da origem HTTPS publicada requer configurar a origem exata acima e conceder a permissão de rede local no navegador; não é declarada validada enquanto não houver um teste manual nessa origem.
