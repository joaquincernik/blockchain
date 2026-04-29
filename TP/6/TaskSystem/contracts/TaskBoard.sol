// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./Task.sol";

/// @title Tablero de tareas
/// @notice Crea tareas, registra sus estados y mantiene listados por etapa.
contract TaskBoard is ITaskRegistry {
    enum Status {
        None,
        ToDo,
        InProgress,
        Done
    }
    struct TaskInfo {
        Status status;
        uint index;
        address creator;
        address asignee;
    }

    mapping(address => TaskInfo) info;
    address[] public toDoList;
    address[] public inProgressList;
    address[] public doneList;

    mapping(address => address[]) public toDoBy;
    mapping(address => address[]) public inProgressBy;
    mapping(address => address[]) public doneBy;

    //eventos
    event TaskCreated(address taskAddress, address reporter, string description);
    event TaskMovedToInProgress(address taskAddress, uint256 index);
    event TaskMovedToInDone(address taskAddress, uint256 index);
    

    function createTask(
        string memory description
    ) public returns (address taskAddress) {
        taskAddress = address((new Task)(description, msg.sender));
        info[taskAddress] = TaskInfo(
            Status.ToDo,
            toDoList.length,
            msg.sender,
            msg.sender
        );
        toDoList.push(taskAddress);
        //createdBy[msg.sender].push(ballot);
        emit TaskCreated(taskAddress, msg.sender, description);
    }
    function todo(uint index) public view returns (address taskAddress) {
        //Devuelve el contrato que está en la posición index de la lista de tareas por hacer (ToDo).
        return toDoList[index];
    }
    function inProgress(uint index) public view returns (address taskAddress) {
        //Devuelve el contrato que está en la posición index de la lista de tareas en progreso (InProgress).
        return toDoList[index];
    }
    function done(uint index) public view returns (address taskAddress) {
        //Devuelve el contrato que está en la posición index de la lista de tareas en progreso (InProgress).
        return doneList[index];
    }
    function todoCount() public view returns (uint256) {
        //Devuelve la cantidad total de tareas actualmente en la lista ToDo.
        return toDoList.length;
    }

    function inProgressCount() public view returns (uint256) {
        //Devuelve la cantidad total de tareas actualmente en la lista ToDo.
        return inProgressList.length;
    }
    function doneCount() public view returns (uint256) {
        //Devuelve la cantidad total de tareas actualmente en la lista ToDo.
        return doneList.length;
    }

    function todoByAssignee(
        address worker
    ) public view returns (address[] memory) {
        //Devuelve la lista de tareas en ToDo cuyo responsable asignado coincide con worker.
        return toDoBy[worker];
    }

    function inProgressByAssignee(
        address worker
    ) public view returns (address[] memory) {
        //Devuelve la lista de tareas en ToDo cuyo responsable asignado coincide con worker.
        return inProgressBy[worker];
    }

    function doneByAssignee(
        address worker
    ) public view returns (address[] memory) {
        //Devuelve la lista de tareas en ToDo cuyo responsable asignado coincide con worker.
        return doneBy[worker];
    }

    //------MODIFIERS --------
    modifier taskRegistered() {
        require(
            info[msg.sender].status != Status.None,
            unicode"La tarea no ha sido registrada"
        );
        _;
    }
    modifier taskToDo() {
        require(
            info[msg.sender].status == Status.ToDo,
            unicode"La tarea tiene que estar en estado ToDo"
        );
        _;
    }
    modifier taskNotDone() {
        require(
            info[msg.sender].status != Status.Done,
            unicode"La tarea no puede estar finalizada"
        );
        _;
    }
    modifier taskInProgress() {
        require(
            info[msg.sender].status == Status.InProgress,
            unicode"La tarea tiene que estar en estado InProgress"
        );
        _;
    }

    // Registra que una tarea pasó a estado InProgress.
    // Requisitos:
    //  * El emisor debe ser una tarea registrada.
    //  * La tarea no debe estar en progreso ni finalizada.
    // Efectos:
    //  * Quita la tarea de `todo`.
    //  * Actualiza su estado e índice.
    //  * La agrega al arreglo `inProgress`.
    //  * Emite `TaskMovedToInProgress`.

    function taskStarted() public taskToDo taskRegistered {
        address task = msg.sender;
        info[task].status = Status.InProgress;
        deleteEntry(info[task].index, toDoList);
        info[task].index = inProgressList.length;
        inProgressList.push(task);
        emit TaskMovedToInProgress(task, inProgressList.length);
    }

    // Registra que una tarea pasó a estado Done.
    // Requisitos:
    //  * El emisor debe ser una tarea registrada.
    //  * La tarea no debe estar finalizada.
    //  * La tarea debe estar en progreso.
    // Efectos:
    //  * Quita la tarea de `inProgress`.
    //  * Actualiza su estado e índice.
    //  * La agrega al arreglo `done`.
    //  * Emite `TaskMovedToDone`.
    function taskCompleted() public taskRegistered taskNotDone taskInProgress {
        address task = msg.sender;
        info[task].status = Status.Done;
        deleteEntry(info[task].index, inProgressList);
        info[task].index = doneList.length;
        doneList.push(task);
        emit TaskMovedToInDone(task, doneList.length);
    }

    function deleteEntry(uint index, address[] storage array) private {
        uint last = array.length - 1;
        
        if (index < last) {
            //si no esta en el ultimo lugar hago esto
            array[index] = array[last]; //remplazo el que se va a ir por el ultimo
            info[array[index]].index = index;
        }
        array.pop();
    }
}
