// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract CFPToken is ERC20, Ownable {
    uint256 public immutable price;

    event TokensPurchased(address indexed buyer, uint256 ethAmount, uint256 tokenAmount);
    event TokensRedeemed(address indexed redeemer, uint256 tokenAmount, uint256 ethAmount);

    constructor(string memory name, string memory symbol, uint256 _price) ERC20(name, symbol) {
        require(_price > 0, "Precio debe ser mayor a cero");
        price = _price;
    }

    function buy() external payable {
        require(msg.value > 0, "Debes enviar ETH");
        uint256 tokens = msg.value * 1e18 / price;
        require(tokens > 0, "Monto insuficiente");
        _mint(msg.sender, tokens); //crear nuevos tokens desde 0
        emit TokensPurchased(msg.sender, msg.value, tokens);
    }

    function redeem(uint256 amount) external {
        require(amount > 0, "Monto invalido");
        require(balanceOf(msg.sender) >= amount, "Saldo insuficiente");
        uint256 ethAmount = amount * price / 1e18;
        require(address(this).balance >= ethAmount, "ETH insuficiente en contrato");
        _burn(msg.sender, amount);
        (bool ok, ) = payable(msg.sender).call{value: ethAmount}(""); //bool vale true o fasle si salio mal
        require(ok, "Transferencia fallida");
        emit TokensRedeemed(msg.sender, amount, ethAmount);
    }

    function withdraw(address payable to) external onlyOwner {
        uint256 balance = address(this).balance;
        require(balance > 0, "No hay fondos para retirar");
        (bool ok, ) = to.call{value: balance}("");
        require(ok, "Transferencia fallida");
    }

    receive() external payable {}
}
