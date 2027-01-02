/// <reference lib="webworker" />

import { hostSelfPlayWorker } from '../ai';
import { TIC_TAC_TOE_AI_CONFIG } from '../tic-tac-toe/ai-config';
import { TIC_TAC_TOE } from '../tic-tac-toe/game';

// Plays the self-play games of a training session. Swap the game and config for another game.
hostSelfPlayWorker(self, TIC_TAC_TOE, TIC_TAC_TOE_AI_CONFIG);
