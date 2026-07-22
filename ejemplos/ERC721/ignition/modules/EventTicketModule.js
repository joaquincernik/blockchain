import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("EventTicketModule", (m) => {
  const ticketPrice = m.getParameter("ticketPrice", 100n * 10n ** 18n);
  const maxTickets = m.getParameter("maxTickets", 500n);

  const token = m.contract("IUAToken");

  const ticketContract = m.contract("EventTicket", [
    "EventTicket",
    "ETIX",
    token,
    ticketPrice,
    maxTickets,
  ]);

  return { token, ticketContract };
});
