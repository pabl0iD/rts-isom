// Wejście narzędzia: udostępnia renderowanie sprite'ów na stronie (uruchamiane w przeglądarce, np. przez Playwright).
import { renderBuildings, renderObjects, renderUnits } from './models';

(window as unknown as { prerender: object }).prerender = { renderObjects, renderBuildings, renderUnits };
