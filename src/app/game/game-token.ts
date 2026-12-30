import { InjectionToken } from '@angular/core';
import type { AiPlayerConfig, GameDefinition } from '../ai';

/** Angular's reference to the game selected in app.config.ts. The AI never reads it. */
export const GAME_DEFINITION = new InjectionToken<GameDefinition>('GAME_DEFINITION');

/** The AI tuning for the selected game, provided in app.config.ts. */
export const AI_PLAYER_CONFIG = new InjectionToken<AiPlayerConfig>('AI_PLAYER_CONFIG');
