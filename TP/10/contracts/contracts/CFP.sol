//SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract CFP {
    // Evento que se emite cuando alguien registra una propuesta
    event ProposalRegistered(
        bytes32 proposal,
        address sender,
        uint256 blockNumber
    );

    event DeliveryRegistered(
        bytes32 indexed proposal,
        address sender,
        uint256 blockNumber
    );

    // Estructura que representa una propuesta
    struct ProposalData {
        address sender;
        uint256 blockNumber;
        uint256 timestamp;
    }

    struct DeliveryData {
        address sender;
        uint256 blockNumber;
        uint256 timestamp;
    }

    //variables de estado
    mapping(bytes32 => ProposalData) public proposalsMapping;
    bytes32[] public proposalsList;

    mapping(bytes32 => DeliveryData) public deliveryMapping;
    bytes32[] public deliverablesList;

    uint256 closingTime_;
    bytes32 callId_;
    address creator_;

    // Devuelve los datos asociados con una propuesta
    function proposalData(
        bytes32 proposal
    ) public view returns (ProposalData memory) {
        return proposalsMapping[proposal];
    }

    // Devuelve la propuesta que está en la posición `index` de la lista de propuestas registradas
    function proposals(uint index) public view returns (bytes32) {
        return proposalsList[index];
    }

    // Timestamp del cierre de la recepción de propuestas
    function closingTime() public view returns (uint256) {
        return closingTime_;
    }

    // Identificador de este llamado
    function callId() public view returns (bytes32) {
        return callId_;
    }

    // Creador de este llamado
    function creator() public view returns (address) {
        return creator_;
    }

    // ----- MODIFIERS -------

    modifier beforeClosingTime() {
        require(closingTime_ > block.timestamp, "Convocatoria cerrada");
        _;
    }

    modifier afterClosingTime() {
        require(closingTime_ <= block.timestamp, unicode"Convocatoria aún abierta");
        _;
    }

    modifier proposalNotRegistered(bytes32 p) {
        require(
            proposalsMapping[p].timestamp == 0,
            "La propuesta ya ha sido registrada"
        );
        _;
    }

    modifier onlyCreator(address sender) {
        require(
            sender == creator(),
            "Solo el creador puede hacer esta llamada"
        );
        _;
    }

    //--------------------------

    /** Construye un llamado con un identificador y un tiempo de cierre.
     *  Si el `timestamp` del bloque actual es mayor o igual al tiempo de cierre especificado,
     *  revierte con el mensaje "El cierre de la convocatoria no puede estar en el pasado".
     */
    constructor(bytes32 _callId, uint256 _closingTime) {
        require(
            _closingTime > block.timestamp,
            "El cierre de la convocatoria no puede estar en el pasado"
        );

        callId_ = _callId;
        closingTime_ = _closingTime;
        creator_ = msg.sender;
    }

    // Devuelve la cantidad de propuestas presentadas
    function proposalCount() public view returns (uint256) {
        return proposalsList.length;
    }

    /** Permite registrar una propuesta espec.
     *  Registra al emisor del mensaje como emisor de la propuesta.
     *  Si el timestamp del bloque actual es mayor que el del cierre del llamado,
     *  revierte con el error "Convocatoria cerrada"
     *  Si ya se ha registrado una propuesta igual, revierte con el mensaje
     *  "La propuesta ya ha sido registrada"
     *  Emite el evento `ProposalRegistered`
     */
    function registerProposal(
        bytes32 proposal
    ) public beforeClosingTime proposalNotRegistered(proposal) {
        proposalsMapping[proposal] = ProposalData(
            msg.sender,
            block.number,
            block.timestamp
        );
        proposalsList.push(proposal);
        emit ProposalRegistered(proposal, msg.sender, block.number);
    }

    /** Permite registrar una propuesta especificando un emisor.
     *  Sólo puede ser ejecutada por el creador del llamado. Si no es así, revierte
     *  con el mensaje "Solo el creador puede hacer esta llamada"
     *  Si el timestamp del bloque actual es mayor que el del cierre del llamado,
     *  revierte con el error "Convocatoria cerrada"
     *  Si ya se ha registrado una propuesta igual, revierte con el mensaje
     *  "La propuesta ya ha sido registrada"
     *  Emite el evento `ProposalRegistered`
     */
    function registerProposalFor(
        bytes32 proposal,
        address sender
    ) public beforeClosingTime proposalNotRegistered(proposal) {
        //le saque el modifier de que solo el creador podia hacer esto ya que este metodo va a ser usado por la api para crear propuestas para otros
        proposalsMapping[proposal] = ProposalData(
            sender,
            block.number,
            block.timestamp
        );
        proposalsList.push(proposal);
        emit ProposalRegistered(proposal, sender, block.number);
    }

    /** Devuelve el timestamp en el que se ha registrado una propuesta.
     *  Si la propuesta no está registrada, devuelve cero.
     */
    function proposalTimestamp(bytes32 proposal) public view returns (uint256) {
        return proposalsMapping[proposal].timestamp;
    }

    function deliveryCount() public view returns (uint256) {
        return deliverablesList.length;
    }

    function deliveries(uint index) public view returns (bytes32) {
        return deliverablesList[index];
    }

    function deliveryData(bytes32 proposal) public view returns (DeliveryData memory) {
        return deliveryMapping[proposal];
    }

    function registerDelivery(
        bytes32 proposal
    ) public afterClosingTime {
        require(
            proposalsMapping[proposal].timestamp > 0,
            "Propuesta no registrada"
        );
        require(
            deliveryMapping[proposal].timestamp == 0,
            "Entrega ya registrada"
        );
        deliveryMapping[proposal] = DeliveryData(
            msg.sender,
            block.number,
            block.timestamp
        );
        deliverablesList.push(proposal);
        emit DeliveryRegistered(proposal, msg.sender, block.number);
    }
}
