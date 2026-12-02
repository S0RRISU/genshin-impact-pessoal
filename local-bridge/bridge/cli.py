from __future__ import annotations

import argparse
import asyncio
import getpass
from typing import cast
from uuid import uuid4

from .account_store import AccountStore, AccountStoreError
from .config import SERVICE_NAME
from .credential_store import CredentialStore, CredentialStoreError
from .doctor import DoctorReport, run_doctor
from .hoyolab_service import HoyolabService
from .models import RegionName, UidAssociation
from .server import serve as run_server

REGIONS = ("America", "Europe", "Asia", "TW_HK_MO", "China")


def _services() -> tuple[AccountStore, CredentialStore, HoyolabService]:
    accounts = AccountStore()
    credentials = CredentialStore()
    return accounts, credentials, HoyolabService(credentials)


def _print_doctor(report: DoctorReport) -> None:
    for check in report.checks:
        state = "OK" if check.ok else "FALHA"
        print(f"{state:5} {check.name}: {check.detail}")
    print("Cofre: verificado" if report.safe_to_serve else "Cofre/ambiente: não aprovado")


def add_account() -> int:
    accounts = AccountStore()
    credentials = CredentialStore()
    credentials.self_test()

    label = input("Nome local da conta: ").strip()
    if not label:
        print("O nome da conta não pode ficar vazio.")
        return 2

    uids: list[UidAssociation] = []
    while True:
        uid = input("UID Genshin (em branco para concluir): ").strip()
        if not uid:
            break
        region = input(f"Região ({'/'.join(REGIONS)}): ").strip()
        if region not in REGIONS:
            print("Região inválida; use uma das opções exibidas.")
            continue
        nickname = input("Apelido opcional deste UID: ").strip() or None
        try:
            association = UidAssociation(uid=uid, region=cast(RegionName, region), nickname=nickname)
        except Exception:
            print("UID inválido; informe somente 6 a 12 dígitos.")
            continue
        if any(item.uid == uid for item in uids):
            print("Esse UID já foi informado nesta conta.")
            continue
        uids.append(association)
    if not uids:
        print("Nenhum UID foi informado; a conta não foi cadastrada.")
        return 2

    ltuid = getpass.getpass("ltuid_v2 (entrada oculta): ").strip()
    ltoken = getpass.getpass("ltoken_v2 (entrada oculta): ").strip()
    if not ltuid or not ltoken:
        print("Os dois cookies são necessários; nada foi salvo.")
        return 2

    account_key = f"acc_{uuid4()}"
    stored: list[str] = []
    try:
        credentials.store_cookie(account_key, "ltuid_v2", ltuid)
        stored.append("ltuid_v2")
        credentials.store_cookie(account_key, "ltoken_v2", ltoken)
        stored.append("ltoken_v2")
        account = accounts.add(label, uids, account_key=account_key)
    except Exception as exc:
        for cookie_name in stored:
            try:
                credentials.backend.delete_password(
                    SERVICE_NAME,
                    credentials._username(account_key, cookie_name),
                )
            except Exception:
                pass
        print(f"Cadastro cancelado ({type(exc).__name__}); nenhum cookie foi exibido.")
        return 1
    finally:
        del ltuid, ltoken

    print(f"Conta cadastrada: {account.account_key} · {account.label} · {len(account.uids)} UID(s).")
    return 0


def list_accounts() -> int:
    accounts, credentials, _ = _services()
    credentials.self_test()
    for account in accounts.load():
        credential_exists = credentials.has_account_credentials(account.account_key)
        print(f"{account.account_key} · {account.label} · credencial: {'sim' if credential_exists else 'não'}")
        for association in account.uids:
            suffix = f" · {association.nickname}" if association.nickname else ""
            print(f"  UID {association.uid} · {association.region}{suffix}")
    return 0


def add_uid() -> int:
    accounts, credentials, _ = _services()
    credentials.self_test()
    saved = accounts.load()
    if not saved:
        print("Nenhuma conta HoYoLAB local cadastrada.")
        return 2
    for account in saved:
        print(f"{account.account_key} · {account.label}")
    account_key = input("accountKey para associar UID: ").strip()
    selected = accounts.find(account_key)
    if selected is None:
        print("Conta não encontrada.")
        return 2
    uid = input("UID Genshin: ").strip()
    region = input(f"Região ({'/'.join(REGIONS)}): ").strip()
    if region not in REGIONS:
        print("Região inválida; use uma das opções exibidas.")
        return 2
    nickname = input("Apelido opcional deste UID: ").strip() or None
    try:
        association = UidAssociation(uid=uid, region=cast(RegionName, region), nickname=nickname)
        updated = accounts.add_uid(account_key, association)
    except Exception as exc:
        print(f"UID não associado ({type(exc).__name__}); credenciais não foram alteradas.")
        return 1
    print(f"UID {association.uid} associado a {updated.account_key} · {association.region}.")
    return 0


def test_sync() -> int:
    accounts, credentials, service = _services()
    credentials.self_test()
    saved = accounts.load()
    if not saved:
        print("Nenhuma conta local cadastrada.")
        return 2
    for account in saved:
        print(f"{account.account_key} · {account.label}")
    account_key = input("accountKey: ").strip()
    selected_account = accounts.find(account_key)
    if selected_account is None:
        print("Conta não encontrada.")
        return 2
    uid = input("UID cadastrado: ").strip()
    if not any(entry.uid == uid for entry in selected_account.uids):
        print("account_mismatch: UID não associado a essa conta.")
        return 2
    result = asyncio.run(service.sync(selected_account, uid))
    character_count = len((result.data or {}).get("characters", []))
    print(f"status: {result.status}")
    print(f"source: {result.source}")
    print(f"uid: {result.uid}")
    print(f"personagens recebidos: {character_count}")
    print(f"updatedAt: {result.updatedAt}")
    if result.errorCode:
        print(f"errorCode: {result.errorCode}")
    if result.message:
        print(f"mensagem: {result.message}")
    return 0 if result.status in {"ok", "partial_data"} else 1


def remove_account() -> int:
    accounts, credentials, _ = _services()
    credentials.self_test()
    saved = accounts.load()
    for account in saved:
        print(f"{account.account_key} · {account.label}")
    account_key = input("accountKey para remover: ").strip()
    selected_account = accounts.find(account_key)
    if selected_account is None:
        print("Conta não encontrada.")
        return 2
    if input(f"Remover {selected_account.label} localmente? [s/N] ").strip().lower() != "s":
        print("Operação cancelada.")
        return 0
    try:
        credentials.delete_account(account_key)
        accounts.remove(account_key)
    except (CredentialStoreError, AccountStoreError) as exc:
        print(f"Remoção incompleta ({type(exc).__name__}); consulte o doctor.")
        return 1
    print("Credenciais e metadados locais removidos. A sessão HoYoLAB remota não foi encerrada.")
    return 0


def doctor() -> int:
    report = run_doctor()
    _print_doctor(report)
    return 0 if report.safe_to_serve else 1


def serve() -> int:
    report = run_doctor()
    _print_doctor(report)
    if not report.safe_to_serve:
        print("Bridge não iniciado: os requisitos de segurança não foram verificados.")
        return 1
    run_server()
    return 0


COMMANDS = {
    "add-account": add_account,
    "list-accounts": list_accounts,
    "add-uid": add_uid,
    "test-sync": test_sync,
    "remove-account": remove_account,
    "doctor": doctor,
    "serve": serve,
}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m bridge.cli")
    parser.add_argument("command", choices=COMMANDS)
    args = parser.parse_args(argv)
    try:
        return COMMANDS[args.command]()
    except (CredentialStoreError, AccountStoreError) as exc:
        print(f"Operação cancelada ({type(exc).__name__}); dados privados não foram exibidos.")
        return 1
    except (KeyboardInterrupt, EOFError):
        print("Operação interrompida.")
        return 130
    except Exception as exc:
        print(f"Operação cancelada ({type(exc).__name__}); detalhes privados foram omitidos.")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
