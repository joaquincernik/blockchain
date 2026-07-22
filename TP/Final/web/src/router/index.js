import { createRouter, createWebHistory } from "vue-router";
import HomePage from "../views/HomePage.vue";
import CreatorsPage from "../views/CreatorsPage.vue";
import CallsPage from "../views/CallsPage.vue";
import CallDetail from "../views/CallDetail.vue";
import RegisterPage from "../views/RegisterPage.vue";
import CreatorDashboard from "../views/CreatorDashboard.vue";
import EditProfile from "../views/EditProfile.vue";
import CreateCall from "../views/CreateCall.vue";
import AdminPanel from "../views/AdminPanel.vue";
import SubmitProposal from "../views/SubmitProposal.vue";
import VerifyProposal from "../views/VerifyProposal.vue";
import PostCloseDelivery from "../views/PostCloseDelivery.vue";
import CallDeliveries from "../views/CallDeliveries.vue";
import RegisterENSPage from "../views/RegisterENSPage.vue";
import TokenPage from "../views/TokenPage.vue";
import FinalizeCall from "../views/FinalizeCall.vue";
import ClaimRefund from "../views/ClaimRefund.vue";

const routes = [
  { path: "/", name: "Home", component: HomePage },
  { path: "/creators", name: "Creators", component: CreatorsPage },
  { path: "/calls", name: "Calls", component: CallsPage },
  { path: "/calls/:callId", name: "CallDetail", component: CallDetail },
  { path: "/register", name: "Register", component: RegisterPage },
  { path: "/register-ens", name: "RegisterENS", component: RegisterENSPage },
  { path: "/dashboard", name: "Dashboard", component: CreatorDashboard },
  { path: "/dashboard/edit-profile", name: "EditProfile", component: EditProfile },
  { path: "/dashboard/create-call", name: "CreateCall", component: CreateCall },
  { path: "/admin", name: "Admin", component: AdminPanel },
  { path: "/submit-proposal/:callId", name: "SubmitProposal", component: SubmitProposal },
  { path: "/verify", name: "Verify", component: VerifyProposal },
  { path: "/deliver/:callId", name: "Deliver", component: PostCloseDelivery },
  { path: "/deliveries/:callId", name: "CallDeliveries", component: CallDeliveries },
  { path: "/tokens", name: "Tokens", component: TokenPage },
  { path: "/finalize/:callId", name: "FinalizeCall", component: FinalizeCall },
  { path: "/refund/:callId", name: "ClaimRefund", component: ClaimRefund },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
