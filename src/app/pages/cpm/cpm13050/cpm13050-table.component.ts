import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TableLazyLoadEvent } from 'primeng/table';
import { TableComponent } from '@others/component/table/table.component';
import { COMMON_IMPORTS } from '@others/component/table/import-table';

@Component({
  selector: 'app-cpm13050-table',
  standalone: true,
  imports: [COMMON_IMPORTS],
  templateUrl: './cpm13050-table.component.html',
  styleUrls: ['../../../others/component/table/table.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CPM13050TableComponent extends TableComponent {
  /** 使用本頁陣列的索引，不使用 PrimeNG 的全域 rowIndex。 */
  private localIndex(row: any): number {
    return this.data.findIndex(item => item._rowKey === row?._rowKey);
  }

  private shop(row: any): string {
    return String(row?.[this.groupRowsBy] ?? '');
  }

  isLastShopRow(row: any): boolean {
    const i = this.localIndex(row);
    return i >= 0 && (i === this.data.length - 1 ||
      this.shop(this.data[i + 1]) !== this.shop(row));
  }

  /** 僅加總本頁連續店家群組，不使用跨頁或全頁的其他群組。 */
  getPageShopSubtotal(row: any, field: string): number {
    const i = this.localIndex(row);
    if (i < 0) return 0;
    const group = this.shop(row);
    let total = 0;
    for (let j = i; j >= 0 && this.shop(this.data[j]) === group; j--) {
      const value = Number(this.data[j]?.[field] ?? 0);
      if (Number.isFinite(value)) total += value;
    }
    return total;
  }

  /** 本報表固定店家優先排序，避免換頁時排序條件改變。 */
  override loadDataLazy(event: TableLazyLoadEvent): void {
    if (!this.totalRecords || this.rowEditing) return;
    const pageSize = event.rows && event.rows > 0 ? event.rows : this.rows;
    const pageIndex = Math.floor((event.first ?? 0) / pageSize) + 1;
    const dateOrder = event.multiSortMeta?.find(s => s.field === 'TXN_Date')?.order
      ?? this.multiSortMeta.find(s => s.field === 'TXN_Date')?.order ?? 1;
    this.selectedPage = pageIndex;
    this.multiSortMeta = [
      { field: 'PKG_disc_shop_name', order: 1 },
      { field: 'TXN_Date', order: dateOrder === -1 ? -1 : 1 }
    ];
    this.lazyLoadData.emit({ pageIndex, pageSize, SortBy: this.multiSortMeta });
  }
}
