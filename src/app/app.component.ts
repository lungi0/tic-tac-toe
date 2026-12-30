import { Component, inject, signal } from '@angular/core';
import { AiSettingsScreen } from './components/ai-settings/ai-settings.component';
import { PlayScreen } from './components/play-screen/play-screen.component';
import { AiModelsService } from './services/ai/ai-models.service';
import { ConsoleApiService } from './services/console/console-api.service';
import { GameMasterService } from './services/play/game-master.service';

export type Screen = 'ai-settings' | 'play';

@Component({
  imports: [AiSettingsScreen, PlayScreen],
  selector: 'app-root',
  styleUrl: './app.component.css',
  templateUrl: './app.component.html',
})
export class App {
  protected readonly screen = signal<Screen>('ai-settings');

  private readonly gameMasterService = inject(GameMasterService);

  constructor() {
    void inject(AiModelsService).initialize();
    inject(ConsoleApiService).expose();
  }

  /** Leaving the Play screen abandons a running match. */
  protected selectScreen(screen: Screen): void {
    if (this.screen() === 'play' && screen !== 'play') {
      this.gameMasterService.stopMatch();
    }
    this.screen.set(screen);
  }
}
