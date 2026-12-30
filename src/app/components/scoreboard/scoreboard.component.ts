import { Component, input } from '@angular/core';
import { Score } from '../../services/store/play-store.service';

@Component({
  imports: [],
  selector: 'app-scoreboard',
  styleUrl: './scoreboard.component.css',
  templateUrl: './scoreboard.component.html',
})
export class Scoreboard {
  readonly score = input.required<Score>();
}
