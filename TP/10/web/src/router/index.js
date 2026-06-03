import { createRouter, createWebHistory } from "vue-router";
import HomePage from "../views/HomePage.vue";
import CreatorsPage from "../views/CreatorsPage.vue";
import CallsPage from "../views/CallsPage.vue";

const routes = [
  { path: "/", name: "Home", component: HomePage },
  { path: "/creators", name: "Creators", component: CreatorsPage },
  { path: "/calls", name: "Calls", component: CallsPage },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
