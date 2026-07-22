// SPDX-License-Identifier: Unlicensed
pragma solidity ^0.8.28;

import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

contract IUAToken is ERC20, Ownable {

    // Definimos el suministro de IUAToken: 1.000.000
    uint256 constant initialSupply = 1000000 * (10**18);

    // 1 ETH = 1000 IUA (en unidades base: 1 wei = 1000 * 10^18 / 10^18 = 0.000...001 IUA)
    uint256 public constant TOKENS_PER_ETH = 1000;

    event TokensPurchased(address indexed buyer, uint256 ethAmount, uint256 tokenAmount);

    constructor() ERC20("IUAToken", "IUA") Ownable(msg.sender) {
        _mint(msg.sender, initialSupply);
    }

    // Permite comprar IUA enviando ETH. La tasa es TOKENS_PER_ETH IUA por ETH.
    function buy() external payable {
        require(msg.value > 0, "Debes enviar ETH para comprar tokens");
        uint256 amount = msg.value * TOKENS_PER_ETH;
        _mint(msg.sender, amount);
        emit TokensPurchased(msg.sender, msg.value, amount);
    }

    // Permite al owner retirar el ETH acumulado por ventas.
    function withdraw(address payable to) external onlyOwner {
        uint256 balance = address(this).balance;
        require(balance > 0, "No hay fondos para retirar");
        (bool ok, ) = to.call{value: balance}("");
        require(ok, "Transferencia fallida");
    }
}
