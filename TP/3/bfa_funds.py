#!/usr/bin/env python3
import json

from web3 import Web3
import argparse
import sys
import getpass
from web3.middleware import ExtraDataToPOAMiddleware

DEFAULT_WEB3_URI = "~/blockchain-iua/bfatest/node/geth.ipc"
w3 = Web3(Web3.IPCProvider(DEFAULT_WEB3_URI))
w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)

def balance(account, unit):
    """Imprime el balance de una cuenta

    :param account: La dirección de la cuenta
    :param unit: Las unidades en las que se desea el resultado. (wei, Kwei, Mwei, Gwei, microether, milliether, ether)
    """
    if unit == 'wei':
        print(f"balance en {unit}: {w3.eth.get_balance(account)}")
    else:
        print(f"balance en {unit}: {w3.from_wei(w3.eth.get_balance(account), unit)}")
    

def transfer(src, dst, amount, unit):
    """Transfiere ether de una cuenta a otra.

    :param src: La dirección de la cuenta de origen.
    :param dst: La dirección de la cuenta de destino.
    :param amount: Monto que se desea transferir.
    :param unit: Unidades en las que está expresado el monto.
    Si la transacción es exitosa, imprime "Transferencia exitosa".
    Si la transacción falla, termina el programa con error e indica la causa.
    """
    if unit == 'wei':
        total_wei = amount
    else:
        total_wei = w3.to_wei(amount, unit)
  
    password = getpass.getpass(prompt=f"Introduce la contraseña para {src}: ")
    src = w3.to_checksum_address(src)
    dst = w3.to_checksum_address(dst)
    try:
        # Intentamos desbloquear por 60 segundos
        #exito = w3.geth.personal.unlock_account(src, password, 60)
        exito = w3.provider.make_request("personal_unlockAccount", [src, password, 60])
        if exito:
            print("Cuenta desbloqueada")
        else:
            print("La contraseña es incorrecta o el nodo rechazó la solicitud.")
            
    except Exception as e:
        print(f"Error unlocking cuenta: {e}")
    
    try:
        tx_hash = w3.eth.send_transaction({'from': src, 'to': dst, 'value': total_wei})
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
        if receipt.status == 1:
            print("Transferencia exitosa")
        else:
            print("La transacción falló", file=sys.stderr)
            sys.exit(1)
    except Exception as e:
        print(f"Error al realizar la transferencia: {e}", file=sys.stderr)
        sys.exit(1)
    

def accounts():
    """Lista las cuentas asociadas con un nodo"""
    cuentas = w3.eth.accounts
    contador = 1
    for cuenta in cuentas:
        print(f"Cuenta numero {contador}: {cuenta}")
        contador += 1

def address(x):
    """Verifica si su argumento tiene forma de dirección ethereum válida"""
    
    if x[:2] == '0x' or x[:2] == '0X':
        try:
            b = bytes.fromhex(x[2:])
            if len(b) == 20:
                return x
        except ValueError:
            pass
    raise argparse.ArgumentTypeError(f"Invalid address: '{x}'")                                                                                                                                               



if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=
        f"""Maneja los fondos de una cuenta en una red ethereum.
        Permite consultar el balance y realizar transferencias. Por defecto, intenta conectarse mediante '{DEFAULT_WEB3_URI}'""")
    parser.add_argument("--uri", help="URI para la conexión con geth",default=DEFAULT_WEB3_URI)
    subparsers = parser.add_subparsers(title="command", dest="command")
    subparsers.required=True
    parser_balance = subparsers.add_parser("balance", help="Obtiene el balance de una cuenta")
    parser_balance.add_argument("--unit", help="Unidades en las que está expresado el monto", choices=['wei', 'Kwei', 'Mwei', 'Gwei', 'microether', 'milliether','ether'], default='wei')
    parser_balance.add_argument("--account", "-a", help="Cuenta de la que se quiere obtener el balance", type=address, required=True)
    parser_transfer = subparsers.add_parser("transfer", help="Transfiere fondos de una cuenta a otra")
    parser_transfer.add_argument("--from", help="Cuenta de origen", type=address, required=True, dest='src')
    parser_transfer.add_argument("--to", help="Cuenta de destino", type=address, required=True, dest='dst')
    parser_transfer.add_argument("--amount", help="Monto a transferir", type=int, required=True)
    parser_transfer.add_argument("--unit", help="Unidades en las que está expresado el monto", choices=['wei', 'Kwei', 'Mwei', 'Gwei', 'microether', 'milliether','ether'], default='wei')
    parser_accounts = subparsers.add_parser("accounts", help="Lista las cuentas de un nodo")
    args = parser.parse_args()
    # La URI elegida por el usuario está disponible como args.uri
    # Lo que sigue probablemente debería estar encerrado en un bloque try: ... except:
    if args.command == "balance":
        addressChecked = address(args.account)
        balance(w3.to_checksum_address(args.account), args.unit)
    elif args.command == "transfer":
        addressChecked = address(args.src)
        addressChecked = address(args.dst)
        transfer(args.src, args.dst, args.amount, args.unit)
    elif args.command == "accounts":
        accounts()
    else:
        print(f"Comando desconocido: {args.command}", file=sys.stderr)
        sys.exit(1)