import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import "./assets/main.css";

const apiUrl = "http://127.0.0.1:5000";
const hardhatUrl = "http://127.0.0.1:8545";

createApp(App, { apiUrl, hardhatUrl }).use(router).mount("#app");
