import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import {
  SavingsFormComponent,
  type SavingsFormValue,
} from '../savings/components/savings-form/savings-form.component';
import { SavingsListComponent } from '../savings/components/savings-list/savings-list.component';
import type { SavingsEntry } from '../savings/models/savings-entry.model';
import { clearUnusedFields } from '../savings/savings-value.util';
import type { ExpenseEntry } from './models/expense-entry.model';
import { currentMonthKey, formatMonth, isMonthKey } from './expense-months.util';
import { ExchangeRateStore } from '../../stores/exchange-rate.store';
import { MetalPriceStore } from '../../stores/metal-price.store';
import { ExpensesStore } from '../../stores/expenses.store';
import { LocaleService } from '../../core/services/locale.service';
import { OverlayStackService } from '../../core/services/overlay-stack.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { DisplayCodePipe } from '../../core/pipes/display-code.pipe';

/** One month of the history (`/expenses/YYYY-MM`): its total and its expense list. */
@Component({
  selector: 'app-expense-month',
  imports: [
    TranslateModule,
    RouterLink,
    DecimalPipe,
    ButtonModule,
    DialogModule,
    SavingsFormComponent,
    SavingsListComponent,
    DisplayCodePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expense-month.html',
})
export class ExpenseMonth implements OnInit {
  readonly exchangeStore = inject(ExchangeRateStore);
  readonly metalStore = inject(MetalPriceStore);
  readonly expensesStore = inject(ExpensesStore);
  readonly overlayStack = inject(OverlayStackService);
  private readonly localeService = inject(LocaleService);
  private readonly toast = inject(ToastService);
  private readonly confirmService = inject(ConfirmService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly editExpenseForm = viewChild<SavingsFormComponent>('editExpenseForm');

  readonly addDialogVisible = signal(false);
  readonly editDialogVisible = signal(false);
  private editingId: string | null = null;

  private readonly monthParam = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('month'))),
    { initialValue: this.route.snapshot.paramMap.get('month') },
  );

  /** The month being shown, or null when the URL isn't one of the history's months. */
  readonly month = computed(() => {
    const key = this.monthParam();
    return isMonthKey(key) && this.expensesStore.months().some((m) => m.key === key) ? key : null;
  });

  readonly monthLabel = computed(() => {
    const key = this.month();
    return key ? formatMonth(key, this.localeService.locale()) : '';
  });

  readonly summary = computed(() => this.expensesStore.months().find((m) => m.key === this.month()));

  readonly entries = computed(() => {
    const key = this.month();
    return key ? this.expensesStore.entriesForMonth()(key) : [];
  });

  /** The current month always stays listed, so it can't be removed. */
  readonly canRemove = computed(() => {
    const key = this.month();
    return !!key && key !== currentMonthKey();
  });

  /** The list shows each expense's saved value, not today's rates. */
  readonly valueFn = (entry: SavingsEntry): number | null =>
    this.expensesStore.expenseValue()(entry as ExpenseEntry);

  constructor() {
    effect(() => {
      if (!this.month()) {
        void this.router.navigate(['/expenses'], { replaceUrl: true });
      }
    });
  }

  ngOnInit(): void {
    this.exchangeStore.loadFromStorage();
    this.metalStore.loadFromStorage();
    this.expensesStore.loadFromStorage();
  }

  onAddClicked(): void {
    this.addDialogVisible.set(true);
  }

  onAdded(entry: SavingsFormValue): void {
    const month = this.month();
    if (!month) return;
    this.expensesStore.addEntry(entry, month);
    this.addDialogVisible.set(false);
    this.toast.success(
      this.translate.instant('toast.saved'),
      this.translate.instant('toast.expenseAdded'),
    );
  }

  onEditClicked(entry: SavingsEntry): void {
    this.editingId = entry.id;
    this.editDialogVisible.set(true);
    setTimeout(() => this.editExpenseForm()?.setValues(entry), 0);
  }

  onEdited(entry: SavingsFormValue): void {
    if (!this.editingId) return;
    this.expensesStore.updateEntry(this.editingId, clearUnusedFields(entry));
    this.editingId = null;
    this.editDialogVisible.set(false);
    this.toast.success(
      this.translate.instant('toast.saved'),
      this.translate.instant('toast.expenseUpdated'),
    );
  }

  confirmRemoveMonth(): void {
    const key = this.month();
    if (!key) return;
    const count = this.entries().length;
    this.confirmService.confirm({
      header: this.translate.instant('expenses.removeMonth'),
      message: this.translate.instant(
        count === 0
          ? 'expenses.removeMonthConfirm'
          : count === 1
            ? 'expenses.removeMonthWithOne'
            : 'expenses.removeMonthWithExpenses',
        { month: this.monthLabel(), count },
      ),
      icon: 'pi pi-trash',
      actionText: this.translate.instant('common.delete'),
      actionSeverity: 'danger',
      onConfirm: () => {
        this.expensesStore.removeMonth(key);
        this.toast.success(
          this.translate.instant('toast.saved'),
          this.translate.instant('toast.monthRemoved'),
        );
        void this.router.navigate(['/expenses'], { replaceUrl: true });
      },
    });
  }

  onReorder(entries: SavingsEntry[]): void {
    const month = this.month();
    if (month) this.expensesStore.reorderMonth(month, entries as ExpenseEntry[]);
  }
}
