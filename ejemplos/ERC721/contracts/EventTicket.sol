// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract EventTicket is ERC721, Ownable {
    IERC20 public paymentToken;
    uint256 public ticketPrice;
    uint256 public maxTickets;
    uint256 public totalMinted;

    event TicketPurchased(address indexed buyer, uint256 indexed tokenId);
    event TicketPriceUpdated(uint256 newPrice);

    constructor(
        string memory name,
        string memory symbol,
        address _paymentToken,
        uint256 _ticketPrice,
        uint256 _maxTickets
    ) ERC721(name, symbol) Ownable(msg.sender) {
        require(_maxTickets > 0, "Debe haber al menos un ticket");
        require(_paymentToken != address(0), unicode"Token de pago inválido");
        require(_ticketPrice > 0, unicode"Precio inválido");

        paymentToken = IERC20(_paymentToken);
        ticketPrice = _ticketPrice;
        maxTickets = _maxTickets;
    }

    /// @notice Comprar una entrada pagando con el token ERC20
    function buyTicket() external {
        require(totalMinted < maxTickets, "Entradas agotadas");

        require(
            paymentToken.transferFrom(msg.sender, address(this), ticketPrice),
            "Pago fallido"
        );

        uint256 tokenId = totalMinted + 1;
        _safeMint(msg.sender, tokenId);
        totalMinted++;

        emit TicketPurchased(msg.sender, tokenId);
    }

    /// @notice Cambia el precio de la entrada (solo owner)
    function setTicketPrice(uint256 newPrice) external onlyOwner {
        require(newPrice > 0, unicode"Precio inválido");
        ticketPrice = newPrice;
        emit TicketPriceUpdated(newPrice);
    }

    /// @notice Retira fondos acumulados por venta de entradas (solo owner)
    function withdraw(address to) external onlyOwner {
        uint256 balance = paymentToken.balanceOf(address(this));
        require(balance > 0, "No hay fondos para retirar");
        require(paymentToken.transfer(to, balance), "Retiro fallido");
    }

    /// @notice Entradas restantes
    function ticketsRemaining() external view returns (uint256) {
        return maxTickets - totalMinted;
    }
}