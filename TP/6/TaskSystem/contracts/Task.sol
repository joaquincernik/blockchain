// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

// Interfaz que debe implementar el tablero para recibir
// notificaciones de cambios de estado de una tarea.
interface ITaskRegistry {
    // Notifica al tablero que la tarea pasó a estado en progreso.
    function taskStarted() external;

    // Notifica al tablero que la tarea pasó a estado finalizada.
    function taskCompleted() external;
}

/// @title Tarea individual del sistema
contract Task {
    event TaskAssigned(
        address indexed reporter,
        address indexed assignee,
        uint256 timestamp
    );
    event TaskStarted(address indexed assignee, uint256 timestamp);
    event TaskCompleted(address indexed assignee, uint256 timestamp);

    string public description_;

    address public creator_;
    address public worker_;

    bool public started_;
    bool public completed_;

    uint256 assignedAt_;
    uint256 startedAt_;
    uint256 completedAt_;

    ITaskRegistry registry;

    constructor(string memory desc, address creator) {
        //aca hacemos una especie de casteo, y decimox que puede usar sus funciones
        registry = ITaskRegistry(msg.sender);
        creator_ = creator;
        description_ = desc;
    }
    //------MODIFIERS --------
    modifier onlyCreator() {
        require(
            msg.sender == creator_,
            unicode"Solo el reporter puede realizar esta accion"
        );
        _;
    }

    modifier onlyWorker() {
        require(
            msg.sender == worker_,
            unicode"Solo el assignee puede realizar esta accion"
        );
        _;
    }
    modifier onlyIfNotStarted() {
        require(!started(), unicode"La tarea ya ha comenzado");
        _;
    }

    modifier onlyInProgress() {
        require(
            started() && !completed(),
            unicode"La tarea no esta en progreso"
        );
        _;
    }

    //Devuelve una string que representa la descripción de la tarea provista en el constructor.
    function description() public view returns (string memory) {
        return description_;
    }

    function reporter() public view returns (address) {
        //Devuelve la dirección del usuario que reportó o creó la tarea.
        return creator_;
    }

    function assignee() public view returns (address) {
        //Devuelve la dirección del usuario asignado para resolver la tarea.
        return worker_;
    }

    function assign(address worker) public onlyCreator onlyIfNotStarted {
        //Asigna la tarea a un trabajador específico.
        //Sólo puede ser invocada por el solicitante.
        //Sólo se puede invocar si la tarea está en estado pendiente (no ha comenzado).
        worker_ = worker;
        assignedAt_ = block.timestamp;
        emit TaskAssigned(msg.sender, worker_, assignedAt_);
    }
    function start() public onlyWorker onlyIfNotStarted {
        //Habilita el comienzo de la resolución de la tarea.
        //  Sólo puede ser invocada por el responsable asignado (trabajador asignado).
        //Sólo puede ser llamada si la tarea está en estado pendiente.
        //Cambia el estado interno a iniciada.
        //Invoca el método taskStarted() de la factoría (el tablero) que creó esta tarea. Esto significa que si el contrato no fue creado por una factoría que implemente la interface ITaskRegistry, el método va a fallar.
        started_ = true;
        startedAt_ = block.timestamp;
        registry.taskStarted();
        emit TaskStarted(msg.sender, startedAt_);
    }

    function started() public view returns (bool) {
        //Devuelve verdadero si la tarea ha comenzado, y falso en caso contrario.
        return started_;
    }

    function completed() public view returns (bool) {
        //Devuelve verdadero si la tarea ha comenzado, y falso en caso contrario.
        return completed_;
    }
    function complete() public onlyWorker onlyInProgress {
        //Marca la tarea como completada.
        //  Sólo puede ser invocada por el responsable asignado.
        // Sólo puede ser invocada si la tarea ya ha comenzado y está en progreso.
        //Cambia el estado interno a completada.
        //Invoca el método taskCompleted() de la factoría que creó esta tarea.
        completed_ = true;
        completedAt_ = block.timestamp;
        registry.taskCompleted();
        emit TaskCompleted(msg.sender, completedAt_);
    }

    function assignedAt() public view returns (uint256) {
        //Devuelve el timestamp Unix (en segundos) del momento en que la tarea fue asignada mediante assign. Devuelve cero si la tarea no ha sido asignada aún.
        return assignedAt_;
    }

    function startedAt() public view returns (uint256) {
        //Devuelve el timestamp Unix (en segundos) del momento en que la tarea fue iniciada mediante start. Devuelve cero si la tarea no ha comenzado aún.
        return startedAt_;
    }

    function completedAt() public view returns (uint256) {
        //Devuelve el timestamp Unix (en segundos) del momento en que la tarea fue completada mediante complete. Devuelve cero si la tarea no ha finalizado aún.
        return completedAt_;
    }
}
