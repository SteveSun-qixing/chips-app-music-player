import { createApp } from 'vue';

import App from './App.vue';
import { ensurePluginInitListener } from './services/plugin-init';
import './styles/app.css';

ensurePluginInitListener();

const app = createApp(App);
app.mount('#app');
