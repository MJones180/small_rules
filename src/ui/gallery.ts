import type { Specimen } from '../store/codec';
import { gallery, type SavedSpecimen } from '../store/storage';
import { button, dialog, toast } from './controls';
import { search } from './finder';
import { backupControls } from './backup';
import { fill, h } from './dom';
import { NAMES } from './overview';

export function createGallery(o: { open: (s: Specimen) => void; copyLink: (s: Specimen) => void }): () => void {
  const box = dialog('Gallery', 'wide');

  const card = (s: SavedSpecimen) => {
    const name = h('input', { type: 'text', class: 'card-name', value: s.name, maxlength: 60, 'aria-label': 'Name of this saved dish', onchange: () => {
      name.value = name.value.trim() || s.name;
      gallery.rename(s.id, name.value);
    } });
    name.addEventListener('keydown', (e) => e.key === 'Enter' && name.blur());
    return h(
      'li',
      { class: 'card' },
      h('button', { type: 'button', class: 'card-image', 'aria-label': `Open ${s.name}`, onclick: () => { box.close(); o.open(s); } }, s.thumb && h('img', { src: s.thumb, alt: '', loading: 'lazy' })),
      name,
      h('div', { class: 'card-foot' },
        h('span', null, `${NAMES[s.mode]}, seed ${s.seed}`),
        button({ icon: 'link', label: 'Copy link', iconOnly: true, kind: 'quiet', onClick: () => o.copyLink(s) }),
        button({ icon: 'trash', label: 'Delete', iconOnly: true, kind: 'quiet', onClick: () => {
          const before = gallery.all();
          gallery.remove(s.id);
          paint();
          toast(`Deleted ${s.name}`, { label: 'Undo', run: () => { gallery.replace(before); paint(); } });
        } })),
    );
  };

  const cards = h('ul', { class: 'cards' });
  const none = h('p', { class: 'hint' }, 'Nothing saved by that name.');
  const find = h('input', { type: 'search', class: 'gallery-find', placeholder: 'Find by name or screen', 'aria-label': 'Find in the gallery', oninput: () => filter() });
  const filter = () => {
    const found = search(gallery.all().map((s) => ({ s, name: s.name, place: NAMES[s.mode] })), find.value).map((f) => card(f.s));
    fill(cards, found);
    none.hidden = found.length > 0;
  };
  const paint = () => {
    const all = gallery.all();
    // A handful can be seen at a glance.
    const many = all.length > 6;
    if (!many) find.value = '';
    filter();
    fill(box.body, all.length ? [many && find, cards, none] : h('div', { class: 'blank' }, h('p', null, 'Nothing collected yet.'), h('p', { class: 'hint' }, 'When a dish does something you like, press Save. It keeps the rules and the seed, so you can grow it again from the start.')), backupControls());
  };
  return () => {
    find.value = '';
    paint();
    box.open();
  };
}
