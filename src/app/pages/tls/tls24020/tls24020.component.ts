import { Component, OnInit } from '@angular/core';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { untilDestroyed } from '@ngneat/until-destroy';
import { TranslateModule } from '@ngx-translate/core';
import { TLS24020ResultData, Tls24020Service } from '@service/api/tls/tls24020.service';
import { DropDownListService, IDropdownItem } from '@service/utility/dropDownList.service';
import { InputNumberRangeComponent } from '@shared/components/input-number-range/input-number-range.component';
import { MultiSelectComponent } from '@shared/components/multi-select/multi-select.component';
import { RadiobuttonComponent } from '@shared/components/radiobutton/radiobutton.component';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { yesterday } from '@shared/models/system/query-form.model';
import { AccordionModule } from 'primeng/accordion';
import { finalize } from 'rxjs';

import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { BasicQueryPageComponent } from '../../../shared/componentextends/basic-qpage/basic-query-page.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { CalendarRangeComponent } from '../../../shared/components/calendar-range/calendar-range.component';
import { addDaysToDate, Column, formatDateToYYYY_MM_DD } from '../../../others/component/table/table.model';
import { DiscCodeEditColumn, PayNoEditColumn, PreOrderEditColumn, TLTIdEditColumn, TLTNoEditColumn, VoidEditColumn } from './tls24020.model';
import { HttpResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';

@Component({
  selector: 'app-tls24020',
  templateUrl: './tls24020.component.html',
  standalone: true,
  imports: [
    MenubarComponent,
    AccordionModule,
    FormsModule,
    ReactiveFormsModule,
    CalendarRangeComponent,
    MultiSelectComponent,
    ButtonComponent,
    TranslateModule,
    InputNumberRangeComponent,
    RadiobuttonComponent,
    ButtonModule,
    TableReportComponent
  ],
})
export class TLS24020Component extends BasicQueryPageComponent<TLS24020ResultData> implements OnInit {
  queryForm = this.formBuilder.group({
    TXN_Date_Start: [yesterday, [Validators.required]], // 銷售日期起 // 預設昨天
    TXN_Date_End: [yesterday, [Validators.required]],   // 銷售日期迄 // 預設昨天
    UPD_Date_Start: [null], // 修正日期起
    UPD_Date_End: [null],   // 修正日期迄
    ECR_No: [null],  // 收銀機號
    TXN_No_Start: [null as null | number, [Validators.max(99999999)]],  // 領取交易序號 起
    TXN_No_End: [null as null | number, [Validators.max(99999999)]],  // 領取交易序號 迄
    EditType: ['TLTNoEdit', [Validators.required]],// 報表型態
    pageSize: [500],
    pageIndex: [1],
    SortBy: [[{ field: 'ID', order: 1 }]],
  });
  btnLoading = false;
  totalRecords = 0;
  lastQueryBody: any;
  ECR_NoOptions: IDropdownItem[] = [];
  EditTypeOptions = [
    { label: '專櫃編號修正', value: 'TLTNoEdit' },
    { label: '折數修正', value: 'DiscCodeEdit' },
    { label: '抽成類別修正', value: 'TLTIdEdit' },
    { label: '付款別修正', value: 'PayNoEdit' },
    { label: '是否為預售交易修正', value: 'PreOrderEdit' },
    { label: '作廢交易+作廢交易取消+折讓單', value: 'VoidEdit' },
  ];

  data: TLS24020ResultData[] = [];
  columns: Column[] = TLTNoEditColumn;
  DataKeyName = 'TLTNoEdit';
  constructor(
    private readonly dropDownList: DropDownListService,
    public readonly tls24020Service: Tls24020Service,
  ) { super(); }
 ngOnInit(): void {
  this.initializePage('TLS24020');

  this.dropDownList.queryPOS1002_DropDownList()
    .pipe(untilDestroyed(this))
    .subscribe(options => {
      this.ECR_NoOptions = options.Data.map(item => ({
        ...item,
        label: `${item.No} - ${item.Name}`
      }));
    });

  this.queryForm.get('EditType')?.valueChanges
    .pipe(untilDestroyed(this))
    .subscribe(editType => {
      switch (editType) {
        case 'TLTNoEdit':
          this.columns = TLTNoEditColumn;
          this.DataKeyName = 'TLTNoEdit';
          break;

        case 'DiscCodeEdit':
          this.columns = DiscCodeEditColumn;
          this.DataKeyName = 'DiscCodeEdit';
          break;

        case 'TLTIdEdit':
          this.columns = TLTIdEditColumn;
          this.DataKeyName = 'TLTIdEdit';
          break;

        case 'PayNoEdit':
          this.columns = PayNoEditColumn;
          this.DataKeyName = 'PayNoEdit';
          break;

        case 'PreOrderEdit':
          this.columns = PreOrderEditColumn;
          this.DataKeyName = 'PreOrderEdit';
          break;

        case 'VoidEdit':
          this.columns = VoidEditColumn;
          this.DataKeyName = 'VoidEdit';
          break;

        default:
          this.columns = [];
          break;
      }

      setTimeout(() => {
        this.onSubmit(this.queryForm);
      }, 0);
    });

  const EditType =
    this.queryStateService.getQueryState(
      this.ProgNo
    )?.value?.EditType;

  if (EditType) {
    this.queryForm.get('EditType')?.patchValue(EditType);
  } else {
    this.columns = TLTNoEditColumn;
  }
}

onSubmit(frm: FormGroup) {
  this.handleSubmit(frm, () => {
    const body = {
      ...frm.value,
      TXN_Date_Start: formatDateToYYYY_MM_DD(
        frm.value.TXN_Date_Start
      ),
      TXN_Date_End: formatDateToYYYY_MM_DD(
        frm.value.TXN_Date_End
      ),
      UPD_Date_End: frm.value.UPD_Date_End
        ? addDaysToDate(frm.value.UPD_Date_End, 1)
        : null,
    };

    this.tls24020Service.queryTLS24020(body)
      .pipe(
        finalize(() => this.loading = false),
        untilDestroyed(this)
      )
      .subscribe(res => {
        this.data = res.Data;
        this.lastQueryBody = body;
        this.totalRecords = res.TotalCount;
      });
  });
}
  private buildExportBody() {
  if (!this.lastQueryBody) {
    return null;
  }

  const {
    pageIndex,
    pageSize,
    ...rest
  } = this.lastQueryBody;

  return rest;
}

onExportPDF(): void {
  this.exportFile('pdf');
}

onExportXLSX(): void {
  this.exportFile('xlsx');
}

private exportFile(type: 'pdf' | 'xlsx'): void {

  const body = this.buildExportBody();

  if (!body) {
    this.messageService?.warnBubble?.(
      '請先執行查詢以產生報表。'
    );
    return;
  }

  this.btnLoading = true;

  const request$ = type === 'pdf'
    ? this.tls24020Service.exportTLS24020PDF(body)
    : this.tls24020Service.exportTLS24020Excel(body);

  request$
    .pipe(
      untilDestroyed(this),
      finalize(() => this.btnLoading = false)
    )
    .subscribe({
      next: response => {
        this.handleFileExport(response, type);
      },
      error: error => {
        console.error('TLS24020 匯出失敗', error);

        this.messageService?.warnBubble?.(
          '報表匯出失敗。'
        );
      }
    });
}

private handleFileExport(
  response: HttpResponse<Blob>,
  type: 'pdf' | 'xlsx'
): void {

  const blob = response.body;

  if (!blob || blob.size === 0) {
    this.messageService?.warnBubble?.(
      '沒有找到符合條件的資料。'
    );
    return;
  }

  const reportName =
    this.EditTypeOptions.find(
      x => x.value === this.lastQueryBody?.EditType
    )?.label ?? '交易資料修正報表';

  const contentDisposition =
    response.headers.get('Content-Disposition');

  let fileName = `${reportName}.${type}`;

  const match = /filename\*=UTF-8''([^;]+)/i
    .exec(contentDisposition ?? '');

  if (match?.[1]) {
    try {
      fileName = decodeURIComponent(match[1]);
    } catch {
      // 使用預設檔名
    }
  }

  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');

  a.href = url;
  a.download = fileName;

  document.body.appendChild(a);

  a.click();

  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
}
