import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import {
  SavingsFormComponent,
  type SavingsFormValue,
} from '../../../savings/components/savings-form/savings-form.component';
import { ExchangeRateStore } from '../../../../stores/exchange-rate.store';
import { ExpensesStore } from '../../../../stores/expenses.store';
import { OverlayStackService } from '../../../../core/services/overlay-stack.service';
import { ToastService } from '../../../../core/services/toast.service';
import {
  VoiceExpenseDialogComponent,
  type VoiceSingleResult,
} from '../voice-expense-dialog/voice-expense-dialog.component';

/**
 * Adding expenses to one month: the manual Add form and the voice/typed (AI) flow, with
 * "Record again" when a voice result isn't right. Used by the month page and by the
 * dashboard's quick expense. Open it with `openManual()` or `openVoice()`.
 */
@Component({
  selector: 'app-expense-add',
  imports: [
    TranslateModule,
    ButtonModule,
    DialogModule,
    SavingsFormComponent,
    VoiceExpenseDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expense-add.component.html',
})
export class ExpenseAddComponent {
  readonly exchangeStore = inject(ExchangeRateStore);
  private readonly expensesStore = inject(ExpensesStore);
  readonly overlayStack = inject(OverlayStackService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  /** Month the expenses are added to, as `YYYY-MM`. */
  readonly month = input.required<string>();

  private readonly addExpenseForm = viewChild<SavingsFormComponent>('addExpenseForm');
  readonly addDialogVisible = signal(false);
  readonly voiceDialogVisible = signal(false);
  /** What was heard when the Add form was filled by voice; null when opened manually. */
  readonly voiceTranscript = signal<string | null>(null);

  openManual(): void {
    this.voiceTranscript.set(null);
    this.addDialogVisible.set(true);
  }

  openVoice(): void {
    this.voiceDialogVisible.set(true);
  }

  /** One expense understood from voice/text: open it in the Add form to confirm. */
  onVoiceSingle({ entry, transcript }: VoiceSingleResult): void {
    this.voiceTranscript.set(transcript);
    this.addDialogVisible.set(true);
    setTimeout(() => this.addExpenseForm()?.setValues({ ...entry, id: '' }), 0);
  }

  /** The voice result in the Add form isn't right: drop it and record again. */
  recordAgain(): void {
    this.addDialogVisible.set(false);
    this.voiceTranscript.set(null);
    this.voiceDialogVisible.set(true);
  }

  /** Several expenses confirmed in the voice dialog. */
  onVoiceMany(entries: SavingsFormValue[]): void {
    for (const entry of entries) this.expensesStore.addEntry(entry, this.month());
    this.toast.success(
      this.translate.instant('toast.saved'),
      this.translate.instant('toast.expensesAdded', { count: entries.length }),
    );
  }

  onAdded(entry: SavingsFormValue): void {
    this.expensesStore.addEntry(entry, this.month());
    this.addDialogVisible.set(false);
    this.toast.success(
      this.translate.instant('toast.saved'),
      this.translate.instant('toast.expenseAdded'),
    );
  }
}
