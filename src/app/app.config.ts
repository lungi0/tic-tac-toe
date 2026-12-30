import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { AI_PLAYER_CONFIG, GAME_DEFINITION } from './game/game-token';
import { TIC_TAC_TOE_AI_CONFIG } from './tic-tac-toe/ai-config';
import { TIC_TAC_TOE } from './tic-tac-toe/game';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: GAME_DEFINITION, useValue: TIC_TAC_TOE },
    { provide: AI_PLAYER_CONFIG, useValue: TIC_TAC_TOE_AI_CONFIG },
  ],
};
