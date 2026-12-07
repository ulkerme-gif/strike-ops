// Haritalar. Yeni harita eklemek için bu klasöre bir dosya ekleyip listeye yaz.
import kumtepe from './kumtepe.js';
import liman from './liman.js';
import kasaba from './kasaba.js';

export const MAPS = [kumtepe, liman, kasaba];
export const mapById = id => MAPS.find(m => m.id === id) || MAPS[0];
