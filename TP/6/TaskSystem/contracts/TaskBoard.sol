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

    mapping(address => TaskInfo) public tasks;
    address[] public toDoList;
    address[] public inProgressList;
    address[] public doneList;

    //mapping(address => address[]) public toDoBy;
    mapping(address => address[]) public inProgressBy;
    mapping(address => address[]) public doneBy;

    //eventos
    event TaskCreated(
        address indexed taskAddress,
        address indexed reporter,
        string description
    );
    event TaskMovedToInProgress(address indexed taskAddress, uint256 index);
    event TaskMovedToDone(address indexed taskAddress, uint256 index);

    function createTask(
        string memory description
    ) public returns (address taskAddress) {
        taskAddress = address(new Task(description, msg.sender));
        tasks[taskAddress] = TaskInfo(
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
        return inProgressList[index];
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

        //ya que al asignar un worker a una tarea no se aplica ninguna funcion de la interfaz, no tenemos forma de saber cuando se le asigna a un worker
        // --- Como en el tp anterior, sacamos la maxima cantidad de tareas del worker ---
        uint count = 0;
        for (uint i = 0; i < toDoList.length; i++) {
            // Casteamos a contrato Task para poder llamar a sus funciones
            Task t = Task(toDoList[i]);
            if (t.assignee() == worker) {
                count++;
            }
        }

        // --- Crear el arreglo con el tamaño exacto ---
        address[] memory result = new address[](count);
        uint currentIndex = 0;

        // --- Llenar el arreglo ---
        for (uint i = 0; i < toDoList.length; i++) {
            Task t = Task(toDoList[i]);
            if (t.assignee() == worker) {
                result[currentIndex] = toDoList[i];
                currentIndex++;
            }
        }
        return result;
    }

    function inProgressByAssignee(
        address worker
    ) public view returns (address[] memory) {
        //Devuelve la lista de tareas en ToDo cuyo responsable asignado coincide con worker.
        //eturn inProgressBy[worker];
        // --- Como en el tp anterior, sacamos la maxima cantidad de tareas del worker ---
        uint count = 0;
        for (uint i = 0; i < inProgressList.length; i++) {
            // Casteamos a contrato Task para poder llamar a sus funciones
            Task t = Task(inProgressList[i]);
            if (t.assignee() == worker) {
                count++;
            }
        }

        // --- Crear el arreglo con el tamaño exacto ---
        address[] memory result = new address[](count);
        uint currentIndex = 0;

        // --- Llenar el arreglo ---
        for (uint i = 0; i < inProgressList.length; i++) {
            Task t = Task(inProgressList[i]);
            if (t.assignee() == worker) {
                result[currentIndex] = inProgressList[i];
                currentIndex++;
            }
        }
        return result;
    }

    function doneByAssignee(
        address worker
    ) public view returns (address[] memory) {
        //Devuelve la lista de tareas en ToDo cuyo responsable asignado coincide con worker.
        // return doneBy[worker];
        // --- Como en el tp anterior, sacamos la maxima cantidad de tareas del worker ---
        uint count = 0;
        for (uint i = 0; i < doneList.length; i++) {
            // Casteamos a contrato Task para poder llamar a sus funciones
            Task t = Task(doneList[i]);
            if (t.assignee() == worker) {
                count++;
            }
        }

        // --- Crear el arreglo con el tamaño exacto ---
        address[] memory result = new address[](count);
        uint currentIndex = 0;

        // --- Llenar el arreglo ---
        for (uint i = 0; i < doneList.length; i++) {
            Task t = Task(doneList[i]);
            if (t.assignee() == worker) {
                result[currentIndex] = doneList[i];
                currentIndex++;
            }
        }
        return result;
    }

    //------MODIFIERS --------
    modifier taskRegistered() {
        require(
            tasks[msg.sender].status != Status.None,
            unicode"La tarea no ha sido registrada"
        );
        _;
    }
    modifier taskToDo() {
        require(
            tasks[msg.sender].status == Status.ToDo,
            unicode"La tarea ya esta en progreso"
        );
        _;
    }

    modifier taskNotCompleted() {
        require(
            tasks[msg.sender].status != Status.Done,
            unicode"La tarea ya fue completada"
        );
        _;
    }
    modifier taskNotInProgress() {
        require(
            tasks[msg.sender].status != Status.InProgress,
            unicode"La tarea ya esta en progreso"
        );
        _;
    }
    modifier taskInProgress() {
        require(
            tasks[msg.sender].status == Status.InProgress,
            unicode"La tarea no esta en progreso"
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

    function taskStarted() public taskNotCompleted taskNotInProgress taskRegistered {
        address task = msg.sender;
        tasks[task].status = Status.InProgress;
        deleteEntry(tasks[task].index, toDoList);
        tasks[task].index = inProgressList.length;
        inProgressList.push(task);
        emit TaskMovedToInProgress(task, tasks[task].index);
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
    function taskCompleted()
        public
        taskRegistered
        taskNotCompleted
        taskInProgress
    {
        address task = msg.sender;
        tasks[task].status = Status.Done;
        deleteEntry(tasks[task].index, inProgressList);
        tasks[task].index = doneList.length;
        doneList.push(task);
        emit TaskMovedToDone(task, tasks[task].index);
    }

    function deleteEntry(uint index, address[] storage array) private {
        uint last = array.length - 1;

        if (index < last) {
            //si no esta en el ultimo lugar hago esto
            array[index] = array[last]; //remplazo el que se va a ir por el ultimo
            tasks[array[index]].index = index;
        }
        array.pop();
    }
}
