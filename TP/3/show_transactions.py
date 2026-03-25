#!/usr/bin/env python3
"""Este programa muestra las transacciones ocurridas en un determinado rango de bloques,
eventualmente restringidas a las que corresponden a una o más direcciones.
Sólo deben considerarse las transacciones que implican transferencia de ether.
Los bloques analizados son todos aquellos comprendidos entre los argumentos first-block
y last-block, ambos incluidos.
Si se omite first-block, se comienza en el bloque 0.
Si se omite last-block, se continúa hasta el último bloque.
Se pueden especificar una o más direcciones para restringir la búsqueda a las transacciones
en las que dichas direcciones son origen o destino.
Si se especifica la opción add, cada vez que se encuentra una transacción que responde a
los criterios de búsqueda, se agregan las cuentas intervinientes a la lista de direcciones
a reportar.
La opción "--short" trunca las direcciones a los 8 primeros caracteres.
La salida debe producirse en al menos los dos formatos siguientes:
'plain': <origen> -> <destino>: <monto> (bloque)
'graphviz': Debe producir un grafo representable por graphviz. Ejemplo (con opcion --short)
digraph Transfers {
"8ffD013B" -> "9F4BA634" [label="1 Gwei (1194114)"]
"8ffD013B" -> "9F4BA634" [label="1 ether (1194207)"]
"9F4BA634" -> "8ffD013B" [label="1 wei (1194216)"]
"8ffD013B" -> "46e2a9e9" [label="2000 ether (1195554)"]
"8ffD013B" -> "8042435B" [label="1000 ether (1195572)"]
"8042435B" -> "8ffD013B" [label="1 ether (1195584)"]
"8ffD013B" -> "55C37a7E" [label="1000 ether (1195623)"]
"8ffD013B" -> "fD52f36a" [label="1000 ether (1195644)"]
}
"""
import argparse
from web3 import Web3
from web3.middleware import ExtraDataToPOAMiddleware

DEFAULT_WEB3_URI = "~/blockchain-iua/bfatest/node/geth.ipc"
w3 = Web3(Web3.IPCProvider(DEFAULT_WEB3_URI))
w3.middleware_onion.inject(ExtraDataToPOAMiddleware, layer=0)



def buscarTransacciones(primer_bloque, ultimo_bloque, addresses, add, short):
    print(f"Buscando transacciones entre los bloques {primer_bloque} y {ultimo_bloque}...")
    lista_transacciones = []
    for i in range(primer_bloque, ultimo_bloque + 1):
        bloque = w3.eth.get_block(i, full_transactions = True)
        if len(bloque.transactions) > 0:
            for tx in bloque.transactions:
                
                #miro solamente las transf de ether
                if tx.value != 0:
                    
                    #aca tomo solamente las direcciones que me dan
                    if len(addresses) > 0:
                        if tx['from'] in addresses or tx.to in addresses:
                            tx_hash = tx.hash 
                            origen = tx['from']
                            destino = tx.to
                            
                            #aca chequeamos add
                            if add:
                                if origen not in addresses:
                                    addresses.append(origen)
                                if destino not in addresses:
                                    addresses.append(destino)
                            # Convertimos el valor de Wei a Ether para leerlo mejor
                            valor_eth = w3.from_wei(tx.value, 'ether')
                            if short:
                                origen = origen[2:10]
                                destino = destino[2:10] #aca cortamos si te piden el short
                            lista_transacciones.append({
                            "hash": tx_hash,
                            "origen": origen,
                            "destino": destino,
                            "value": valor_eth,
                            "numero_bloque": i 
                            })
                            print("Se agrego una transaccion a la lista ...")
                            
                    else:
                        tx_hash = tx.hash 
                        origen = tx['from']
                        destino = tx.to
                        # Convertimos el valor de Wei a Ether para leerlo mejor
                        valor_eth = w3.from_wei(tx.value, 'ether')
                        if short:
                            origen = origen[2:10]
                            destino = destino[2:10] #aca cortamos si te piden el short
                        lista_transacciones.append({
                        "hash": tx_hash,
                        "origen": origen,
                        "destino": destino,
                        "value": valor_eth,
                        "numero_bloque": i 
                        })
                        print("Se agrego una transaccion a la lista ...")
        if i % 250000 == 0:
            print(f"Inspeccionando bloque {i}")
    imprimir_transacciones_plain(lista_transacciones)
    imprimir_transacciones_graphviz(lista_transacciones)
    
    
def imprimir_transacciones_plain(lista_transacciones):
    for transaccion in lista_transacciones:
        print(f"plain: {transaccion['origen']} ->  {transaccion['destino']}: {transaccion['value']} ETH ({transaccion['numero_bloque']})")        
        

def imprimir_transacciones_graphviz(lista_transacciones):
    print("digraph Transfers {")
    
    for transaccion in lista_transacciones:
        origen = transaccion['origen']
        destino = transaccion['destino']
        print(f'"{origen}" -> "{destino}" [label="{transaccion["value"]} ETH ({transaccion["numero_bloque"]})"]')
        
    print("}")

def address(x):
    """Verifica si su argumento tiene forma de dirección ethereum válida"""

    if x[:2] == "0x" or x[:2] == "0X":
        try:
            b = bytes.fromhex(x[2:])
            if len(b) == 20:
                return x
        except ValueError:
            pass
    raise argparse.ArgumentTypeError(f"Invalid address: '{x}'")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "addresses",
        metavar="ADDRESS",
        type=address,
        nargs="*",
        help="Direcciones a buscar",
    )
    parser.add_argument(
        "--add",
        help="Agrega las direcciones encontradas a la búsqueda",
        action="store_true",
        default=False,
    )
    parser.add_argument(
        "--first-block",
        "-f",
        help="Primer bloque del rango en el cual buscar",
        type=int,
        default=0,
    )
    parser.add_argument(
        "--last-block",
        "-l",
        help="Último bloque del rango en el cual buscar",
        type=int,
        default=w3.eth.block_number,
    )
    parser.add_argument(
        "--format",
        help="Formato de salida",
        choices=["plain", "graphviz"],
        default="plain",
    )
    parser.add_argument(
        "--short",
        help="Trunca las direcciones a los 8 primeros caracteres",
        action="store_true",
    )
    parser.add_argument(
        "--uri", help="URI para la conexión con geth", default=DEFAULT_WEB3_URI
    )
    args = parser.parse_args()
    buscarTransacciones(
        args.first_block,
        args.last_block,
        args.addresses,
        args.add,
        args.short
    )