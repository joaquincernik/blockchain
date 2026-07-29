//SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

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

    event CallFinalized(address indexed creator, bytes32 callId);
    event RefundClaimed(address indexed proposer, uint256 amount);
    event GuaranteeWithdrawn(address indexed proposer, uint256 amount);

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

    // Garantía de oferta (ERC-20)
    IERC20 public token;
    uint256 public guaranteeAmount;
    bool public finalized;
    mapping(address => bool) public refundable;
    mapping(address => bool) public hasClaimed;
    mapping(address => bool) public depositors;
    mapping(address => bool) public hasSubmitted;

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
     *  `_token`: dirección del contrato ERC-20 (address(0) si no hay garantía)
     *  `_guaranteeAmount`: monto de garantía en tokens (0 si no hay garantía)
     */
    constructor(bytes32 _callId, uint256 _closingTime, address _token, uint256 _guaranteeAmount) {
        require(
            _closingTime > block.timestamp,
            "El cierre de la convocatoria no puede estar en el pasado"
        );

        callId_ = _callId;
        closingTime_ = _closingTime;
        creator_ = msg.sender;

        if (_guaranteeAmount > 0) {
            require(_token != address(0), "Se requiere direccion del token");
            token = IERC20(_token);
            guaranteeAmount = _guaranteeAmount;
        }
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

    // ----- GARANTÍA DE OFERTA -----

    function hasGuarantee() public view returns (bool) {
        return guaranteeAmount > 0;
    }

    /** Registra una propuesta con garantía de oferta.
     *  Transfiere `guaranteeAmount` tokens del oferente al contrato CFP
     *  mediante el patrón approve/transferFrom.
     *  Solo funciona si el llamado tiene garantía (> 0).
     */
    function submitProposalWithGuarantee(
        bytes32 proposal
    ) public beforeClosingTime proposalNotRegistered(proposal) {
        require(guaranteeAmount > 0, unicode"Este llamado no requiere garantía");

        proposalsMapping[proposal] = ProposalData(
            msg.sender,
            block.number,
            block.timestamp
        );
        proposalsList.push(proposal);
        hasSubmitted[msg.sender] = true;
        emit ProposalRegistered(proposal, msg.sender, block.number);
    }

    /** Transfiere tokens de garantía desde el oferente al contrato CFP.
     *  El oferente debe haber llamado approve(cfpAddress, amount) previamente.
     *  Esta función es llamada por el oferente desde su wallet.
     */
    function depositGuarantee(address proposer) public {
        require(guaranteeAmount > 0, unicode"Este llamado no requiere garantía");
        require(
            token.transferFrom(proposer, address(this), guaranteeAmount),
            unicode"Transferencia de garantía fallida"
        );
        depositors[proposer] = true;
    }

    /** Permite a un oferente retirar su garantía antes de registrar una propuesta.
     *  Solo funciona si el oferente depositó tokens pero aún no registró propuesta.
     *  Marca al oferente como ya reclamado para evitar doble cobro vía claimRefund.
     */
    function withdrawGuarantee() public {
        require(guaranteeAmount > 0, unicode"Este llamado no requiere garantía");
        require(depositors[msg.sender], unicode"No has depositado garantía");
        require(!hasSubmitted[msg.sender], unicode"Ya registraste una propuesta");
        require(!hasClaimed[msg.sender], unicode"Ya gestionaste tu garantía");

        depositors[msg.sender] = false;
        hasClaimed[msg.sender] = true;
        require(
            token.transfer(msg.sender, guaranteeAmount),
            unicode"Transferencia de devolución fallida"
        );
        emit GuaranteeWithdrawn(msg.sender, guaranteeAmount);
    }

    /** Finaliza el llamado y establece quiénes tienen derecho a devolución.
     *  Solo puede ser invocada por el creador después del tiempo de cierre.
     */
    function finalize(
        address[] calldata refundableProposers
    ) public afterClosingTime {
        require(msg.sender == creator_, "Solo el creador puede finalizar");
        require(!finalized, "Ya fue finalizado");

        for (uint256 i = 0; i < refundableProposers.length; i++) {
            refundable[refundableProposers[i]] = true;
        }
        finalized = true;
        emit CallFinalized(msg.sender, callId_);
    }

    /** Permite a un oferente con derecho a devolución retirar sus tokens.
     *  Mecanismo pull: el oferente ejecuta esta función para recibir sus tokens.
     */
    function claimRefund() public {
        require(finalized, unicode"El llamado no ha sido finalizado");
        require(refundable[msg.sender], unicode"No tienes derecho a devolución");
        require(!hasClaimed[msg.sender], unicode"Ya reclamaste la devolución");

        hasClaimed[msg.sender] = true;
        require(
            token.transfer(msg.sender, guaranteeAmount),
            unicode"Transferencia de devolución fallida"
        );
        emit RefundClaimed(msg.sender, guaranteeAmount);
    }

    /** Devuelve el total de propuestas registradas. */
    function totalProposals() public view returns (uint256) {
        return proposalsList.length;
    }
}
