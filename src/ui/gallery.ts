import type { Specimen } from '../store/codec';
import { gallery, type SavedSpecimen } from '../store/storage';
import { button, dialog, toast } from './controls';
import { fill, h } from './dom';

const MODE_LABEL = { particles: 'Particles', automata: 'Automata', chemistry: 'Chemistry', lenia: 'Lenia', sand: 'Sand', flock: 'Flocks', slime: 'Slime', creatures: 'Creatures', evolution: 'Evolution', genetics: 'Genetics' };

export function createGallery(o: { open: (s: Specimen) => void; copyLink: (s: Specimen) => void }): () => void {
  const box = dialog('Gallery', 'wide');

  const card = (s: SavedSpecimen) => {
    const name = h('input', { type: 'text', class: 'card-name', value: s.name, maxlength: 60, 'aria-label': 'Specimen name', onchange: () => {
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
        h('span', null, `${MODE_LABEL[s.mode]}, seed ${s.seed}`),
        button({ icon: 'link', label: 'Copy link', iconOnly: true, kind: 'quiet', onClick: () => o.copyLink(s) }),
        button({ icon: 'trash', label: 'Delete', iconOnly: true, kind: 'quiet', onClick: () => {
          const before = gallery.all();
          gallery.remove(s.id);
          paint();
          toast(`Deleted ${s.name}`, { label: 'Undo', run: () => { gallery.replace(before); paint(); } });
        } })),
    );
  };

  const paint = () => {
    const all = gallery.all();
    fill(box.body, all.length ? h('ul', { class: 'cards' }, all.map(card)) : h('div', { class: 'blank' }, h('p', null, 'Nothing collected yet.'), h('p', { class: 'hint' }, 'When a dish does something you like, press Save. It keeps the rules and the seed, so you can grow it again from the start.')));
  };
  return () => {
    paint();
    box.open();
  };
}
