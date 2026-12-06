import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';
import './platinum-theme.css';
import './platinum-finish.css';
import { installTouchControls } from './game/TouchControls';

createApp(App).mount('#app');
installTouchControls();
