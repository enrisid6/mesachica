import {nextEdition} from './editionCycle.js';

// One selection for the whole document, including lazy sections and React remounts.
export const edition=nextEdition(window);
document.title='LA MESA CHICA — '+edition.mastheads.motto+'.';
