export type BridgeUid = { uid: string; region: string; nickname?: string | null }
export type BridgeAccount = { accountKey: string; label: string; uids: BridgeUid[]; credentialExists: boolean }
export type BridgeHealth = {
  status: 'ok'
  version: string
  keyringBackend: string
  windowsCredentialManagerVerified: boolean
  persistence: string
}

export type HoyolabSyncResult = {
  status: 'ok' | 'partial_data' | 'auth_expired' | 'account_mismatch' | 'error'
  source?: string
  accountKey?: string
  uid: string
  updatedAt?: string
  data?: Record<string, unknown>
  errorCode?: string
  message?: string
}

export class BridgeServiceError extends Error {
  readonly code: string
  readonly status?: number

  constructor(message: string, code: string, status?: number) {
    super(message)
    this.name = 'BridgeServiceError'
    this.code = code
    this.status = status
  }
}

type LoopbackRequestInit = RequestInit & { targetAddressSpace: 'loopback' }
type Fetcher = typeof fetch
const BRIDGE_BASE_URL = 'http://127.0.0.1:8765'

function loopbackInit(init: RequestInit): LoopbackRequestInit {
  return { ...init, mode: 'cors', cache: 'no-store', targetAddressSpace: 'loopback' }
}

export async function queryLoopbackPermission(): Promise<PermissionState | 'unsupported'> {
  if (!navigator.permissions?.query) return 'unsupported'
  try {
    const descriptor = { name: 'loopback-network' } as unknown as PermissionDescriptor
    const result = await navigator.permissions.query(descriptor)
    return result.state
  } catch {
    // Older browsers do not know this permission name; an explicit fetch gesture can still prompt.
    return 'unsupported'
  }
}

export function assertSecureContext(isSecure = globalThis.isSecureContext, hostname = globalThis.location?.hostname): void {
  const loopbackPage = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
  if (!isSecure && !loopbackPage) {
    throw new BridgeServiceError('O acesso ao Bridge exige uma página segura (HTTPS) ou localhost.', 'secure_context_required')
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}, fetcher: Fetcher = fetch, baseUrl = BRIDGE_BASE_URL): Promise<T> {
  if (typeof window !== 'undefined') assertSecureContext()
  let response: Response
  try {
    response = await fetcher(`${baseUrl}${path}`, loopbackInit(init))
  } catch {
    throw new BridgeServiceError('Bridge local indisponível ou bloqueado pelo navegador. Inicie o Local Bridge e permita acesso a loopback nas configurações deste site.', 'bridge_offline')
  }
  let payload: unknown
  try { payload = await response.json() } catch { payload = undefined }
  if (!response.ok) {
    const object = isRecord(payload) ? payload : {}
    if (['auth_expired', 'account_mismatch', 'error'].includes(String(object.status))) return payload as T
    const detail = isRecord(object.detail) ? object.detail : object
    const code = typeof detail.error === 'string' ? detail.error : `http_${response.status}`
    const message = typeof detail.message === 'string' ? detail.message : `O Bridge respondeu com HTTP ${response.status}.`
    throw new BridgeServiceError(message, code, response.status)
  }
  if (!isRecord(payload)) throw new BridgeServiceError('Resposta do Bridge em formato inválido.', 'invalid_payload', response.status)
  return payload as T
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function getBridgeHealth(fetcher: Fetcher = fetch): Promise<BridgeHealth> {
  const health = await requestJson<BridgeHealth>('/v1/health', {}, fetcher)
  if (health.status !== 'ok' || health.windowsCredentialManagerVerified !== true || health.persistence !== 'LOCAL_MACHINE') {
    throw new BridgeServiceError('Bridge respondeu, mas não confirmou o cofre local.', 'vault_unverified')
  }
  return health
}

export async function getBridgeAccounts(fetcher: Fetcher = fetch): Promise<BridgeAccount[]> {
  const result = await requestJson<{ accounts?: unknown }>('/v1/accounts', {}, fetcher)
  if (!Array.isArray(result.accounts)) throw new BridgeServiceError('A lista de contas do Bridge está inválida.', 'invalid_accounts')
  return result.accounts.flatMap((item): BridgeAccount[] => {
    if (!isRecord(item) || typeof item.accountKey !== 'string' || typeof item.label !== 'string' || !Array.isArray(item.uids) || typeof item.credentialExists !== 'boolean') return []
    const uids = item.uids.flatMap((association): BridgeUid[] => {
      if (!isRecord(association) || typeof association.uid !== 'string' || typeof association.region !== 'string') return []
      return [{ uid: association.uid, region: association.region, ...(typeof association.nickname === 'string' ? { nickname: association.nickname } : {}) }]
    })
    return [{ accountKey: item.accountKey, label: item.label, uids, credentialExists: item.credentialExists }]
  })
}

export async function connectBridge(fetcher: Fetcher = fetch): Promise<{ health: BridgeHealth; accounts: BridgeAccount[] }> {
  if (typeof window !== 'undefined') assertSecureContext()
  const permission = await queryLoopbackPermission()
  if (permission === 'denied') {
    throw new BridgeServiceError('O Chrome bloqueou o acesso ao loopback. Permita “Acesso a apps neste dispositivo” nas configurações do site e tente novamente.', 'loopback_permission_denied')
  }
  const [health, accounts] = await Promise.all([getBridgeHealth(fetcher), getBridgeAccounts(fetcher)])
  return { health, accounts }
}

export async function syncHoyolabAccount(accountKey: string, uid: string, fetcher: Fetcher = fetch): Promise<HoyolabSyncResult> {
  const result = await requestJson<HoyolabSyncResult>(`/v1/accounts/${encodeURIComponent(accountKey)}/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sorrisu-Bridge': '1' },
    body: JSON.stringify({ uid }),
  }, fetcher)
  if (result.uid !== uid || !['ok', 'partial_data', 'auth_expired', 'account_mismatch', 'error'].includes(result.status)) {
    throw new BridgeServiceError('Resposta de sincronização não corresponde ao UID solicitado.', 'invalid_sync_response')
  }
  return result
}
