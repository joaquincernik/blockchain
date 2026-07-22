pragma solidity ^0.5.16;

import "./VeryBuggyBank.sol";

contract FixedBank is VeryBuggyBank {
    bool private locked;

    modifier noReentrant() {
        require(!locked, "reentrant call");
        locked = true;
        _;
        locked = false;
    }

    function withdraw(uint amount) public noReentrant enoughFunds(amount) {
        msg.sender.call.value(amount)("");
        accounts[msg.sender].balance -= amount;
        emit Withdraw(msg.sender, amount);
    }
}
