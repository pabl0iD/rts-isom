// Wersja gry z package.json (jedno źródło dla przeglądarki, serwera i testów): zapisy i powtórki pamiętają, z jakiej wersji pochodzą.
import { version } from '../package.json';

export const GAME_VERSION: string = version;
