import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import {
  AudioRecorderService,
  type RecorderError,
} from '../../../../core/services/audio-recorder.service';
import { OverlayStackService } from '../../../../core/services/overlay-stack.service';
import { DisplayCodePipe } from '../../../../core/pipes/display-code.pipe';
import type { SavingsFormValue } from '../../../savings/components/savings-form/savings-form.component';
import {
  VoiceExpenseError,
  VoiceExpenseService,
  type VoiceErrorKind,
} from '../../voice-expense.service';

type Step = 'recording' | 'typing' | 'working' | 'review' | 'error';
type ErrorKind = VoiceErrorKind | RecorderError;

/** The one expense that was understood, and what was heard (or typed). */
export interface VoiceSingleResult {
  entry: SavingsFormValue;
  transcript: string;
}

/**
 * Say (or type) expenses → Gemini → review. One expense is handed to the parent to open in the
 * normal Add form; several are shown here to check and add together.
 */
@Component({
  selector: 'app-voice-expense-dialog',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    TranslateModule,
    ButtonModule,
    DialogModule,
    TextareaModule,
    DisplayCodePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './voice-expense-dialog.component.html',
  styles: `
    .voice-pulse {
      animation: voice-pulse 1.6s ease-out infinite;
    }
    @keyframes voice-pulse {
      0% {
        transform: scale(0.8);
        opacity: 0.9;
      }
      100% {
        transform: scale(1.25);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .voice-pulse {
        animation: none;
      }
    }
  `,
})
export class VoiceExpenseDialogComponent {
  private readonly voice = inject(VoiceExpenseService);
  private readonly overlayStack = inject(OverlayStackService);
  readonly recorder = inject(AudioRecorderService);

  readonly visible = model(false);
  readonly baseCurrency = input.required<string>();
  /** Exactly one expense was understood: the parent opens it in the Add form. */
  readonly single = output<VoiceSingleResult>();
  /** The user confirmed several expenses. */
  readonly many = output<SavingsFormValue[]>();

  readonly step = signal<Step>('recording');
  readonly typedText = signal('');
  readonly transcript = signal('');
  readonly items = signal<SavingsFormValue[]>([]);
  readonly errorKind = signal<ErrorKind>('failed');
  private lastInput: 'audio' | 'text' = 'audio';

  readonly timer = computed(() => {
    const s = this.recorder.seconds();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  readonly canRecord = AudioRecorderService.isSupported();

  onShow(): void {
    this.overlayStack.register('voice-expense', () => this.visible.set(false));
    this.typedText.set('');
    if (this.canRecord) {
      void this.startRecording();
    } else {
      this.step.set('typing');
    }
  }

  onHide(): void {
    this.recorder.cancel();
    this.overlayStack.release('voice-expense');
    this.step.set('recording');
    this.items.set([]);
    this.transcript.set('');
  }

  async startRecording(): Promise<void> {
    this.lastInput = 'audio';
    this.step.set('recording');
    try {
      await this.recorder.start(() => void this.stopRecording());
    } catch (e) {
      this.showError(e);
    }
  }

  async stopRecording(): Promise<void> {
    if (!this.recorder.recording()) return;
    this.step.set('working');
    try {
      const audio = await this.recorder.stop();
      this.handleResult(await this.voice.parseAudio(audio, this.baseCurrency()));
    } catch (e) {
      this.showError(e);
    }
  }

  typeInstead(): void {
    this.recorder.cancel();
    this.lastInput = 'text';
    this.step.set('typing');
  }

  async readText(): Promise<void> {
    const text = this.typedText().trim();
    if (!text) return;
    this.lastInput = 'text';
    this.step.set('working');
    try {
      this.handleResult(await this.voice.parseText(text, this.baseCurrency()));
    } catch (e) {
      this.showError(e);
    }
  }

  tryAgain(): void {
    if (this.lastInput === 'text' || !this.canRecord) {
      this.step.set('typing');
    } else {
      void this.startRecording();
    }
  }

  removeItem(index: number): void {
    this.items.update((list) => list.filter((_, i) => i !== index));
    if (!this.items().length) this.tryAgain();
  }

  addAll(): void {
    this.many.emit(this.items());
    this.visible.set(false);
  }

  private handleResult(result: { transcript: string; expenses: SavingsFormValue[] }): void {
    this.transcript.set(result.transcript);
    if (result.expenses.length === 1) {
      this.single.emit({ entry: result.expenses[0], transcript: result.transcript });
      this.visible.set(false);
      return;
    }
    this.items.set(result.expenses);
    this.step.set('review');
  }

  private showError(e: unknown): void {
    this.recorder.cancel();
    if (e instanceof VoiceExpenseError) {
      this.errorKind.set(e.kind);
      if (e.kind === 'empty') this.transcript.set(e.message === 'empty' ? '' : e.message);
    } else if (e === 'denied' || e === 'unsupported' || e === 'failed') {
      this.errorKind.set(e);
    } else {
      this.errorKind.set('failed');
    }
    this.step.set('error');
  }
}
