import { Rng } from './rng';

const GENUS = ['Volvox', 'Vorticella', 'Stentor', 'Lacrymaria', 'Didinium', 'Euplotes', 'Spirostomum', 'Noctiluca', 'Ceratium', 'Pandorina', 'Gonium', 'Actinophrys', 'Closterium', 'Micrasterias', 'Navicula', 'Synura', 'Dinobryon', 'Coleps', 'Tetrahymena', 'Bursaria', 'Halteria', 'Cothurnia', 'Zoothamnium', 'Stylonychia'];
const SPECIES = ['vagans', 'tremula', 'errans', 'gregaria', 'saltans', 'lucida', 'orbicularis', 'fugax', 'avida', 'quieta', 'mirabilis', 'catenata', 'socialis', 'spiralis', 'velox', 'pallida', 'radiata', 'undulans', 'timida', 'insolita', 'nocturna', 'hesperia', 'vivax', 'elegans'];

/** A plausible field name for a specimen, stable for a given seed. */
export function specimenName(seed: number): string {
  const rng = new Rng(seed ^ 0x5bd1e995);
  return `${rng.pick(GENUS)} ${rng.pick(SPECIES)}`;
}
