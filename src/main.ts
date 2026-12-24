import '@fontsource-variable/instrument-sans/standard.css';
import '@fontsource/newsreader/400-italic.css';
import './styles/app.css';
import { App } from './app';
import { storage } from './store/storage';
import { button } from './ui/controls';
import { fill, h } from './ui/dom';
import { workOffline } from './offline';

const root = document.getElementById('app')!;
try {
  new App(root);
} catch (e) {
  console.error(e);
  // What was on screen last time is the likeliest cause, and the only thing given up here.
  fill(root, h('div', { class: 'broken' },
    h('h1', null, 'Small Rules could not start'),
    h('p', null, 'Starting fresh usually fixes it. Your gallery and your progress are kept. Only the dishes you had open are reset.'),
    button({ icon: 'reset', label: 'Start fresh', kind: 'primary', onClick: () => {
      for (const key of ['drafts', 'mode', 'daily']) storage.set(key, null);
      location.replace(location.pathname);
    } })));
}
workOffline();
