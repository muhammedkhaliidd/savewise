import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { ExchangeRateStore } from '../../stores/exchange-rate.store';
import { MetalPriceStore } from '../../stores/metal-price.store';
import { ExpensesStore } from '../../stores/expenses.store';
import { LocaleService } from '../../core/services/locale.service';
import { OverlayStackService } from '../../core/services/overlay-stack.service';
import { ToastService } from '../../core/services/toast.service';
import { DisplayCodePipe } from '../../core/pipes/display-code.pipe';
import { isTouchDevice } from '../../core/utils/is-touch-device';
import {
  currentMonthKey,
  formatMonth,
  monthKey,
  monthKeyToDate,
  yearOf,
} from './expense-months.util';

/** Expenses tab: totals, then the months grouped by year (newest first). */
@Component({
  selector: 'app-expenses',
  imports: [
    TranslateModule,
    RouterLink,
    DecimalPipe,
    FormsModule,
    AccordionModule,
    ButtonModule,
    DatePickerModule,
    DialogModule,
    DisplayCodePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expenses.html',
})
export class Expenses implements OnInit {
  readonly exchangeStore = inject(ExchangeRateStore);
  private readonly metalStore = inject(MetalPriceStore);
  readonly expensesStore = inject(ExpensesStore);
  readonly overlayStack = inject(OverlayStackService);
  private readonly localeService = inject(LocaleService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);

  readonly currentMonth = currentMonthKey();
  readonly currentMonthLabel = computed(() =>
    formatMonth(this.currentMonth, this.localeService.locale())
  );
  /** Touch devices pick from the calendar only, so the keyboard can't shift the page and close it. */
  readonly pickerReadonly = isTouchDevice();

  readonly yearGroups = computed(() => {
    const locale = this.localeService.locale();
    return this.expensesStore.years().map((y) => ({
      ...y,
      months: y.months.map((m) => ({ ...m, label: formatMonth(m.key, locale) })),
    }));
  });

  /** Years the user opened or closed; null until they do, meaning "newest year open". */
  private readonly openYearsChoice = signal<string[] | null>(null);
  readonly openYears = computed(
    () =>
      this.openYearsChoice() ??
      this.expensesStore
        .years()
        .slice(0, 1)
        .map((y) => y.year)
  );

  /** "All months", or the chosen range in words. */
  readonly averageHint = computed(() => {
    const locale = this.localeService.locale();
    const { start, end } = this.expensesStore.averageRange();
    const label = (key: string) => formatMonth(key, locale);
    if (start && end) return `${label(start)} – ${label(end)}`;
    if (start) return this.translate.instant('expenses.rangeFrom', { month: label(start) });
    if (end) return this.translate.instant('expenses.rangeUntil', { month: label(end) });
    return this.translate.instant('expenses.allMonths');
  });

  // Add month dialog
  readonly addMonthVisible = signal(false);
  readonly pickedMonth = signal<Date | null>(null);

  // Average range dialog
  readonly averageVisible = signal(false);
  readonly rangeStart = signal<Date | null>(null);
  readonly rangeEnd = signal<Date | null>(null);

  ngOnInit(): void {
    this.exchangeStore.loadFromStorage();
    this.metalStore.loadFromStorage();
    this.expensesStore.loadFromStorage();
  }

  onOpenYearsChange(value: unknown): void {
    const list = Array.isArray(value) ? value : value == null ? [] : [value];
    this.openYearsChoice.set(list.map(String));
  }

  openAddMonth(): void {
    this.pickedMonth.set(monthKeyToDate(this.currentMonth));
    this.addMonthVisible.set(true);
  }

  addMonth(): void {
    const date = this.pickedMonth();
    if (!date) return;
    const key = monthKey(date);
    const added = this.expensesStore.addMonth(key);
    const year = yearOf(key);
    if (!this.openYears().includes(year)) {
      this.openYearsChoice.set([...this.openYears(), year]);
    }
    this.addMonthVisible.set(false);
    const month = formatMonth(key, this.localeService.locale());
    if (added) {
      this.toast.success(
        this.translate.instant('toast.saved'),
        this.translate.instant('toast.monthAdded', { month })
      );
    } else {
      this.toast.info(
        this.translate.instant('expenses.addMonth'),
        this.translate.instant('toast.monthExists', { month })
      );
    }
    void this.router.navigate(['/expenses', key]);
  }

  openAverageSettings(): void {
    const { start, end } = this.expensesStore.averageRange();
    this.rangeStart.set(start ? monthKeyToDate(start) : null);
    this.rangeEnd.set(end ? monthKeyToDate(end) : null);
    this.averageVisible.set(true);
  }

  resetAverageRange(): void {
    this.rangeStart.set(null);
    this.rangeEnd.set(null);
  }

  saveAverageRange(): void {
    const start = this.rangeStart();
    const end = this.rangeEnd();
    this.expensesStore.setAverageRange(start ? monthKey(start) : null, end ? monthKey(end) : null);
    this.averageVisible.set(false);
    this.toast.success(
      this.translate.instant('toast.saved'),
      this.translate.instant('toast.averageRangeSaved')
    );
  }
}
