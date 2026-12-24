import '@fontsource-variable/instrument-sans/standard.css';
import '@fontsource/newsreader/400-italic.css';
import './styles/app.css';
import { App } from './app';
import { workOffline } from './offline';

new App(document.getElementById('app')!);
workOffline();
