import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { ExpenseAddComponent } from '../../../expenses/components/expense-add/expense-add.component';
import { currentMonthKey, formatMonth } from '../../../expenses/expense-months.util';
import { LocaleService } from '../../../../core/services/locale.service';

/** Dashboard shortcut: add an expense to the current month, by hand or by voice. */
@Component({
  selector: 'app-quick-expense',
  imports: [TranslateModule, RouterLink, ButtonModule, ExpenseAddComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 shadow-sm sm:p-4"
      aria-labelledby="quick-expense-title"
    >
      <span
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
        aria-hidden="true"
      >
        <i class="pi pi-receipt"></i>
      </span>
      <div class="min-w-0 flex-1 leading-tight">
        <h3 id="quick-expense-title" class="font-semibold text-[var(--color-text)]">
          {{ 'dashboard.quickExpense.title' | translate }}
        </h3>
        <a
          [routerLink]="['/expenses', month()]"
          class="text-xs text-[var(--color-text-muted)] underline-offset-2 hover:text-[var(--color-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
        >
          {{ 'dashboard.quickExpense.hint' | translate: { month: monthLabel() } }}
        </a>
      </div>
      <p-button
        icon="pi pi-microphone"
        severity="primary"
        [outlined]="true"
        [rounded]="true"
        [ariaLabel]="'voice.open' | translate"
        (onClick)="openVoice()"
      />
      <p-button
        icon="pi pi-plus"
        severity="primary"
        [rounded]="true"
        [ariaLabel]="'expenses.addExpense' | translate"
        (onClick)="openManual()"
      />
    </section>

    <app-expense-add #expenseAdd [month]="month()" />
  `,
})
export class QuickExpenseComponent {
  private readonly localeService = inject(LocaleService);
  private readonly expenseAdd = viewChild.required<ExpenseAddComponent>('expenseAdd');

  /** Refreshed on every open, so an app left open past midnight uses the new month. */
  readonly month = signal(currentMonthKey());
  readonly monthLabel = computed(() => formatMonth(this.month(), this.localeService.locale()));

  openManual(): void {
    this.month.set(currentMonthKey());
    this.expenseAdd().openManual();
  }

  openVoice(): void {
    this.month.set(currentMonthKey());
    this.expenseAdd().openVoice();
  }
}
