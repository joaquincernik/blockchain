//SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./CFP.sol";

interface IReverseRegistrar {
    function setNameFor(address addr, string calldata name) external returns (bytes32);
}

contract CFPFactory {
    // Evento que se emite cuando se crea un llamado a presentación de propuestas
    event CFPCreated(address creator, bytes32 callId, CFP cfp);
    event CreatorRegistered(address creator);
    event CreatorUnauthorized(address creator);
    event CreatorAuthorized(address creator);

    enum AccountStatus {
        None,
        Pending,
        Registered,
        Authorized
    }
    struct CallForProposals {
        address creator;
        CFP cfp;
    }

    struct AccountInfo {
        AccountStatus status;
        uint index; //esta numero me sirve para saber en que posicion esta del array de pending o de creators
    }

    // ------
    mapping(bytes32 => CallForProposals) public cfpMapping;
    mapping(address => AccountInfo) public accountMapping;
    mapping(address => bytes32[]) public createdByMapping;

    address[] public creatorsList;
    address[] public pendingList;

    address public admin;
    address owner_;
    // -----------------

    // ----- MODIFIERS -------

    modifier callNotCreated(bytes32 callId) {
        require(
            cfpMapping[callId].creator == address(0),
            "El llamado ya existe"
        );
        _;
    }

    modifier accountAuthorized(address sender) {
        require(
            accountMapping[sender].status == AccountStatus.Authorized,
            "No autorizado"
        );
        _;
    }

    modifier accountNotRegistered(address sender) {
        require(
            accountMapping[sender].status == AccountStatus.None,
            "Ya se ha registrado"
        );
        _;
    }

    modifier accountNotAdmin(address sender) {
        require(sender != admin, "El administrador no se puede registrar");
        _;
    }

    modifier onlyFactoryCreator() {
        require(
            msg.sender == owner_,
            "Solo el creador puede hacer esta llamada"
        );
        _;
    }

    //--------------------------

    constructor(address adminAddress) {
        owner_ = msg.sender;
        admin = adminAddress;
    }

    // Dirección del dueño de la factoría
    function owner() public view returns (address) {
        return owner_;
    }

    // Devuelve el llamado asociado con un callId
    function calls(
        bytes32 callId
    ) public view returns (CallForProposals memory) {
        return cfpMapping[callId];
    }

    // Devuelve la dirección de un creador de la lista de creadores
    function creators(uint index) public view returns (address) {
        return creatorsList[index];
    }

    /** Crea un llamado, con un identificador y un tiempo de cierre
     *  Si ya existe un llamado con ese identificador, revierte con el mensaje de error "El llamado ya existe"
     *  Si el emisor no está autorizado a crear llamados, revierte con el mensaje "No autorizado"
     */
    function create(
        bytes32 callId,
        uint256 timestamp
    )
        public
        accountAuthorized(msg.sender)
        callNotCreated(callId)
        returns (CFP)
    {
        CFP newCFP = CFP((new CFP)(callId, timestamp));

        cfpMapping[callId] = CallForProposals(msg.sender, newCFP);

        createdByMapping[msg.sender].push(callId); // id del contrato creado a la lista de contratos creados por el sender

        emit CFPCreated(msg.sender, callId, newCFP);
        return newCFP;
    }

    /**
     * Crea un llamado, estableciendo a `creator` como creador del mismo.
     * Sólo puede ser invocada por el dueño de la factoría.
     * Se comporta en todos los demás aspectos como `createFor(bytes32 callId, uint timestamp)`
     */
    function createFor(
        bytes32 callId,
        uint timestamp,
        address creator
    )
        public
        onlyFactoryCreator
        accountAuthorized(creator)
        callNotCreated(callId)
        returns (CFP)
    {
        CFP newCFP = CFP((new CFP)(callId, timestamp));

        createdByMapping[creator].push(callId); // id del contrato creado a la lista de contratos creados por el sender

        cfpMapping[callId] = CallForProposals(creator, newCFP);
        emit CFPCreated(creator, callId, newCFP);
        return newCFP;
    }

    /** Configura la resolución inversa ENS para un llamado.
     *  Asocia la dirección del contrato CFP con el nombre ENS dado.
     *  Solo puede ser invocada por el creador del llamado.
     */
    function configureCallENS(
        bytes32 callId,
        string calldata ensName,
        address reverseRegistrar
    )
        public
    {
        require(
            cfpMapping[callId].creator == msg.sender,
            "No autorizado"
        );
        address cfpAddress = address(cfpMapping[callId].cfp);
        require(cfpAddress != address(0), "El llamado no existe");
        IReverseRegistrar(reverseRegistrar).setNameFor(cfpAddress, ensName);
    }

    // Devuelve la cantidad de cuentas que han creado llamados.
    function creatorsCount() public view returns (uint256) {
        return creatorsList.length;
    }

    /// Devuelve el identificador del llamado que está en la posición `index` de la lista de llamados creados por `creator`
    function createdBy(
        address creator,
        uint256 index
    ) public view returns (bytes32) {
        return createdByMapping[creator][index];
        // lo mismo a decir
        //array = createdByMapping[creator];
        // callId = array[index] -> call id de la posicion index del arreglo creado por creator
    }

    // Devuelve la cantidad de llamados creados por `creator`
    function createdByCount(address creator) public view returns (uint256) {
        return createdByMapping[creator].length;
    }

    /** Permite a un usuario registrar una propuesta, para un llamado con identificador `callId`.
     *  Si el llamado no existe, revierte con el mensaje  "El llamado no existe".
     *  Registra la propuesta en el llamado asociado con `callId` y pasa como creador la dirección del emisor del mensaje.
     */
    function registerProposal(bytes32 callId, bytes32 proposal) public {
        require(
            address(cfpMapping[callId].cfp) != address(0),
            "El llamado no existe"
        );
        cfpMapping[callId].cfp.registerProposalFor(proposal, msg.sender);
    }
    

    /** Permite que una cuenta se registre para poder crear llamados.
     *  El registro queda en estado pendiente hasta que el dueño de la factoría lo autorice.
     *  Si ya se ha registrado, revierte con el mensaje "Ya se ha registrado"
     */
    function register()
        public
        accountNotRegistered(msg.sender)
        accountNotAdmin(msg.sender)
    {
        pendingList.push(msg.sender);
        accountMapping[msg.sender].status = AccountStatus.Registered;
        accountMapping[msg.sender].index = pendingList.length - 1;
        emit CreatorRegistered(msg.sender);
    }

    /** Autoriza a una cuenta a crear llamados.
     *  Sólo puede ser ejecutada por el dueño de la factoría.
     *  En caso contrario revierte con el mensaje "Solo el creador puede hacer esta llamada".
     *  Si la cuenta se ha registrado y está pendiente, la quita de la lista de pendientes.
     */
    function authorize(address creator) public onlyFactoryCreator {
        if (accountMapping[creator].status == AccountStatus.Registered) {
            deleteEntry(accountMapping[creator].index, pendingList);
        }
        creatorsList.push(creator);
        accountMapping[creator].status = AccountStatus.Authorized;
        accountMapping[creator].index = creatorsList.length - 1;

        emit CreatorAuthorized(creator);
    }

    /** Quita la autorización de una cuenta para crear llamados.
     *  Sólo puede ser ejecutada por el dueño de la factoría.
     *  En caso contrario revierte con el mensaje "Solo el creador puede hacer esta llamada".
     *  Si la cuenta se ha registrado y está pendiente, la quita de la lista de pendientes.
     */
    function unauthorize(address creator) public onlyFactoryCreator {
        if (accountMapping[creator].status == AccountStatus.Registered) {
            deleteEntry(accountMapping[creator].index, pendingList);
        }
        if (accountMapping[creator].status == AccountStatus.Authorized) {
            deleteEntry(accountMapping[creator].index, creatorsList);
        }
        accountMapping[creator].status = AccountStatus.None;
        emit CreatorUnauthorized(creator);
    }

    // Devuelve la lista de todas las registraciones pendientes.
    // Sólo puede ser ejecutada por el dueño de la factoría
    // En caso contrario revierte con el mensaje "Solo el creador puede hacer esta llamada".
    function getAllPending()
        public
        view
        onlyFactoryCreator
        returns (address[] memory)
    {
        return pendingList;
    }

    // Devuelve la registración pendiente con índice `index`
    // Sólo puede ser ejecutada por el dueño de la factoría
    // En caso contrario revierte con el mensaje "Solo el creador puede hacer esta llamada".
    function getPending(
        uint256 index
    ) public view onlyFactoryCreator returns (address) {
        return pendingList[index];
    }

    // Devuelve la cantidad de registraciones pendientes.
    // Sólo puede ser ejecutada por el dueño de la factoría
    // En caso contrario revierte con el mensaje "Solo el creador puede hacer esta llamada".
    function pendingCount() public view onlyFactoryCreator returns (uint256) {
        return pendingList.length;
    }

    // Devuelve verdadero si una cuenta se ha registrado, tanto si su estado es pendiente como si ya se la ha autorizado.
    function isRegistered(address account) public view returns (bool) {
        if (accountMapping[account].status == AccountStatus.None) {
            return false;
        } else {
            return true;
        }
    }

    // Devuelve verdadero si una cuenta está autorizada a crear llamados.
    function isAuthorized(address account) public view returns (bool) {
        if (accountMapping[account].status == AccountStatus.Authorized) {
            return true;
        } else {
            return false;
        }
    }

    function deleteEntry(uint index, address[] storage array) private {
        uint last = array.length - 1;

        if (index < last) {
            //si no esta en el ultimo lugar hago esto
            array[index] = array[last]; //remplazo el que se va a ir por el ultimo
            accountMapping[array[index]].index = index;
        }
        array.pop();
    }
}
