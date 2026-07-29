// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./ENSRegistry.sol";
import "./interfaces/INameResolver.sol";
import "./interfaces/IAddrResolver.sol";

/**
 * ReverseRegistrar — permite asociar una dirección Ethereum a un nombre ENS.
 *
 * La resolución "directa" va de nombre → dirección (via addr() en el resolutor).
 * La resolución "inversa" va de dirección → nombre, y es lo que permite que
 * una aplicación muestre "alice.test" en lugar de "0x70997...C8" para una cuenta.
 *
 * ENS reserva el dominio especial "addr.reverse" para este propósito. Cada
 * dirección tiene un nodo inverso calculado como:
 *
 *   namehash("<addr_lowercase_sin_0x>.addr.reverse")
 *
 * Este contrato debe ser el propietario del nodo "addr.reverse" en el registro,
 * de modo que pueda crear subnodos para cada dirección.
 *
 * Para que setName() funcione, el contrato necesita un resolutor configurado
 * (setDefaultResolver) que implemente la función setName(bytes32, string).
 */
contract ReverseRegistrar {

    // Nodo de "addr.reverse" — calculado offline como namehash("addr.reverse")
    bytes32 public constant ADDR_REVERSE_NODE =
        0x91d1777781884d03a6757a803996e38de2a42967fb37eeaca72729271025a9e2;

    ENSRegistry   public immutable registry;
    INameResolver public defaultResolver;

    event ReverseClaimed(address indexed addr, bytes32 indexed node);
    event DefaultResolverChanged(address resolver);

    constructor(ENSRegistry _registry) {
        registry = _registry;
    }

    function setDefaultResolver(INameResolver _resolver) external {
        defaultResolver = _resolver;
        emit DefaultResolverChanged(address(_resolver));
    }

    /**
     * Registra el nombre primario del llamante.
     * Crea el nodo inverso para msg.sender y almacena `name` en el resolutor.
     *
     * @param name  El nombre ENS a asociar, ej: "alice.test"
     * @return node El nodo inverso creado
     */
    function setName(string calldata name) external returns (bytes32) {
        return _setName(msg.sender, msg.sender, name);
    }

    /**
     * Registra el nombre primario para una dirección arbitraria.
     * Permite que un contrato (ej: CFPFactory) establezca el nombre
     * inverso de otra dirección (ej: un contrato CFP desplegado).
     *
     * @param addr  La dirección cuyo reverse se quiere configurar
     * @param name  El nombre ENS a asociar, ej: "mi-llamado.llamados.cfp"
     * @return node El nodo inverso creado
     */
    function setNameFor(address addr, string calldata name) external returns (bytes32) {
        return _setName(addr, addr, name);
    }

    /**
     * Ídem setNameFor pero permite especificar el owner del nodo reverso.
     * Útil cuando un contrato (ej: CFPFactory) configura el reverse de otra
     * dirección pero quiere que el dueño sea un tercero (ej: el creador).
     *
     * @param addr  La dirección cuyo reverse se quiere configurar
     * @param owner La dirección que recibirá la propiedad del nodo reverso
     * @param name  El nombre ENS a asociar
     * @return node El nodo inverso creado
     */
    function setNameFor(address addr, address owner, string calldata name) external returns (bytes32) {
        return _setName(addr, owner, name);
    }

    /**
     * Calcula el nodo inverso de una dirección:
     *   keccak256(ADDR_REVERSE_NODE ‖ keccak256(<addr_hex_lowercase>))
     */
    function node(address addr) public pure returns (bytes32) {
        return keccak256(
            abi.encodePacked(ADDR_REVERSE_NODE, _labelHash(addr))
        );
    }

    // ── Internos ──────────────────────────────────────────────────────────────

    function _setName(address addr, address owner, string calldata name)
        internal
        returns (bytes32)
    {
        require(address(defaultResolver) != address(0), "ReverseRegistrar: sin resolutor");

        // Anti-spoofing: verificar que el nombre resuelve hacia la dirección
        bytes32 nameNode = _namehash(name);
        address nameResolver = registry.resolver(nameNode);
        require(nameResolver != address(0), "ReverseRegistrar: nombre sin resolutor");
        address resolved = IAddrResolver(nameResolver).addr(nameNode);
        require(resolved == addr, "ReverseRegistrar: nombre no apunta a la direccion");

        bytes32 labelHash = _labelHash(addr);

        // Creamos el subnode con este contrato como propietario temporal para
        // poder llamar a resolver.setName() con autorización.
        bytes32 reverseNode = registry.setSubnodeRecord(
            ADDR_REVERSE_NODE,
            labelHash,
            address(this),
            address(defaultResolver),
            0
        );

        defaultResolver.setName(reverseNode, name);

        // Transferimos la propiedad al destinatario final
        registry.setOwner(reverseNode, owner);

        emit ReverseClaimed(addr, reverseNode);
        return reverseNode;
    }

    /**
     * Devuelve el keccak256 de la representación hex en minúsculas de una
     * dirección (sin el prefijo "0x"), que es el label del nodo inverso.
     */
    function _labelHash(address addr) internal pure returns (bytes32) {
        return keccak256(_toHexString(addr));
    }

    function _toHexString(address addr) internal pure returns (bytes memory) {
        bytes memory result = new bytes(40);
        bytes16 hexChars = "0123456789abcdef";
        uint160 value = uint160(addr);
        for (int i = 39; i >= 0; i--) {
            result[uint(i)] = hexChars[value & 0xf];
            value >>= 4;
        }
        return result;
    }

    function _namehash(string calldata name) internal pure returns (bytes32) {
        bytes32 current = bytes32(0);
        uint256 length = bytes(name).length;
        if (length == 0) return current;

        uint256 labelStart = length;
        for (uint256 i = length; i > 0; i--) {
            if (bytes(name)[i - 1] == 0x2e) {
                if (labelStart > i) {
                    current = keccak256(abi.encodePacked(current, keccak256(bytes(name[i:labelStart]))));
                }
                labelStart = i - 1;
            }
        }
        if (labelStart > 0) {
            current = keccak256(abi.encodePacked(current, keccak256(bytes(name[0:labelStart]))));
        }
        return current;
    }
}
