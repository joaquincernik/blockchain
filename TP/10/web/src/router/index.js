import { createRouter, createWebHistory } from "vue-router";
import HomePage from "../views/HomePage.vue";
import CreatorsPage from "../views/CreatorsPage.vue";
import CallsPage from "../views/CallsPage.vue";
import RegisterPage from "../views/RegisterPage.vue";
import CreatorDashboard from "../views/CreatorDashboard.vue";
import EditProfile from "../views/EditProfile.vue";
import CreateCall from "../views/CreateCall.vue";
import AdminPanel from "../views/AdminPanel.vue";

const routes = [
  { path: "/", name: "Home", component: HomePage },
  { path: "/creators", name: "Creators", component: CreatorsPage },
  { path: "/calls", name: "Calls", component: CallsPage },
  { path: "/register", name: "Register", component: RegisterPage },
  { path: "/dashboard", name: "Dashboard", component: CreatorDashboard },
  { path: "/dashboard/edit-profile", name: "EditProfile", component: EditProfile },
  { path: "/dashboard/create-call", name: "CreateCall", component: CreateCall },
  { path: "/admin", name: "Admin", component: AdminPanel },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
