import { makeBackup, restoreBackup } from '../store/backup';
import { today } from '../store/progress';
import { button, toast } from './controls';
import { h } from './dom';

/** Saved dishes and progress live in this browser alone, so this is the way to move or protect them. */
export function backupControls(): HTMLElement {
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Backup file' });
  file.addEventListener('change', async () => {
    const picked = file.files?.[0];
    file.value = '';
    if (!picked) return;
    const problem = restoreBackup(await picked.text());
    if (problem) return toast(problem);
    // Every screen reads its records when it starts.
    toast('Backup added. Reloading…');
    setTimeout(() => location.reload(), 700);
  });
  const save = () => {
    const url = URL.createObjectURL(new Blob([makeBackup()], { type: 'application/json' }));
    h('a', { href: url, download: `small-rules-backup-${today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast('Backup saved to your downloads.');
  };
  return h('footer', { class: 'backup' },
    h('p', { class: 'hint' }, 'Your gallery and progress live only in this browser. A backup holds both, and restoring one adds to what is here without replacing it.'),
    h('div', { class: 'row' }, button({ icon: 'save', label: 'Save a backup', onClick: save }), button({ icon: 'reset', label: 'Restore a backup', onClick: () => file.click() }), file));
}
