import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';
import './platinum-theme.css';
import './platinum-finish.css';
import './game/MainMenu.css';
import { installMainMenu } from './game/MainMenu';
import { installTouchControls } from './game/TouchControls';

const app = createApp(App);
const appRoot = app.mount('#app').$el as HTMLElement;
installMainMenu(appRoot);
installTouchControls();
