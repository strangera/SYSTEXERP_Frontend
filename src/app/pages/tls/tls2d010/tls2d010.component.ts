import { AsyncPipe } from '@angular/common';
import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { untilDestroyed } from '@ngneat/until-destroy';
import { TranslateModule } from '@ngx-translate/core';
import { Option } from '@service/utility/dropdown-api.model';
import { DropdownApiService } from '@service/utility/dropdown-api.service';
import { BasicQueryPageComponent } from '@shared/componentextends/basic-qpage/basic-query-page.component';
import { DialogComponent } from '@shared/components/dialog/dialog.component';
import { formatAmount, formatDate } from '@others/component/table/table.model';
import { FileExportService } from '@shared/service/file-export.service';
import { AccordionModule } from 'primeng/accordion';
import { FileSelectEvent, FileUploadModule } from 'primeng/fileupload';
import { finalize } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Tls2d010Service } from '../../../service/api/tls/tls2d010.service';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { CalendarComponent } from '../../../shared/components/calendar/calendar.component';
import { DropdownComponent } from '../../../shared/components/dropdown/dropdown.component';
import { MultiSelectComponent } from '../../../shared/components/multi-select/multi-select.component';
import { RadiobuttonComponent } from '../../../shared/components/radiobutton/radiobutton.component';
import { TableReportComponent } from '../../../shared/components/table-report/table-report.component';
@Component({
  selector: 'app-tls2d010',
  templateUrl: './tls2d010.component.html',
  standalone: true,
  imports: [
    AsyncPipe,
    MenubarComponent,
    ButtonComponent,
    AccordionModule,
    FormsModule,
    ReactiveFormsModule,
    RadiobuttonComponent,
    MultiSelectComponent,
    CalendarComponent,
    DropdownComponent,
    TableReportComponent,
    TranslateModule,
    FileUploadModule,
    DialogComponent
  ]
})
export class TLS2D010Component extends BasicQueryPageComponent<any> implements OnInit {
  currentCreateType: 'normal' | 'counter' = 'counter';
  queryForm = this.formBuilder.group({
    tlt_noList: [[]], // 專櫃編號
    CAP_ItemList: [[]],
    AccNoList: [[]], // 會計科目代號
    org_idList: [[] as number[]], // 組織
    tpy_YYYYMM: [], // 扣款年月
    tpy_date: [], // 扣款日期
    tlt_floorList: [null], // 樓層
    pod_noList: [[]], // 維護日
    CRT_USR_No: [''],
    GUI_FLAG: [''],
    pageSize: [1000],
    pageIndex: [1], // 你將初始頁碼改為 1
    SortBy: [[{ field: 'tlt_no', order: 1 }]],
  });
  deleteForm = this.formBuilder.group({
    tpy_YYYYMM: [null, Validators.required],    // 扣款年月
    tlt_floorList: [null, Validators.required], // 樓層
    CRT_USR_No: [''],                           // 建立者
  });

  columns: any[] = [
    { field: 'tlt_no', header: '專櫃編號', visible: true },
    { field: 'tlt_name', header: '櫃位名稱', visible: true },
    { field: 'CAP_Item', header: '扣款項目', visible: true },
    { field: 'CAP_Name', header: '扣款名稱', visible: true },
    { field: 'AccNo', header: '會計科目代號', visible: true },
    { field: 'AccCName', header: '會計科目名稱', visible: true },
    { field: 'org_id', header: '組織代號', visible: true },
    { field: 'Org_Name', header: '組織名稱', visible: true },
    { field: 'pod_no', header: '活動名稱', visible: true },
    { field: 'tpy_date', header: '扣款日期', visible: true, format: formatDate },
    { field: 'GUI_FLAG', header: '是否開立發票', visible: true, format: (value: string) => value === 'Y' ? '是' : value === 'N' ? '否' : '' },
    { field: 'tpy_net', header: '扣款(未稅)', visible: true, format: formatAmount, align: 'right' },
    { field: 'remarks', header: '備註', visible: true },
    { field: 'CRT_USR_Name', header: '建立者', visible: true },
    { field: 'CRT_Date', header: '建立時間', visible: true, format: formatDate },
    { field: 'UPD_USR_Name', header: '修改者', visible: true },
    { field: 'UPD_Date', header: '修改時間', visible: true, format: formatDate },
  ];

totalRecords = 0;
totalAmount = 0;
footerData: any = null;
data: any[] = [];
  selectedFile?: File;
  AccNoOptions: Option[] = [];
  tlt_noOptions: Option[] = [];
  org_idOptions: Option[] = [];
  CAP_ItemOptions: Option[] = [];
  CRT_USR_NoOptions: Option[] = [];
  tlt_floorListOption = this.dropdown.querySys3900();
  pod_noOptions: any[] = [];
  dialogVisible = false;
  @ViewChild('fileInput') fileInput!: ElementRef;

  get f() {
    return this.queryForm.controls;
  }

  constructor(
    private tls2d010Service: Tls2d010Service,
    private readonly fileExportService: FileExportService,
    public readonly dropdown: DropdownApiService,
  ) {
    super();
  }

  ngOnInit(): void {
    this.initializePage('TLS2D010', '/TLS/TLS2D010CRU', this.queryForm, (form) => this.onSubmit(form));
    // 查專櫃下拉
    this.dropdown.queryTLTTALENTDropDownList().subscribe((res) => {
      this.tlt_noOptions = (res || []).map((item: any) => ({
        value: item.talent_id,
        label: `${item.tlt_no}-${item.tlt_name}`,
        No: item.tlt_no,
        Name: item.tlt_name
      }));
    });

    this.dropdown.queryAps1003ForTls2d010({ CAP_ItemList: [] }).subscribe((res) => {
      this.CAP_ItemOptions = (res || [])
        .filter((item) => item.CAP_Type !== '0')
        .map(({ CAP_Item, CAP_Name, ...rest }) => ({
          ...rest,
          CAP_Item,
          CAP_Name,
          value: CAP_Item,
          label: `${CAP_Item}-${CAP_Name}`,
          No: CAP_Item,
          Name: CAP_Name
        }));
    });

    this.dropdown.queryGls1005().subscribe((res) => {
      this.AccNoOptions = (res || []).map((item: any) => ({
        value: item.No,
        label: `${item.No}-${item.Name}`,
        No: item.No,
        Name: item.Name
      }));
    });
    this.dropdown.querySys3100().subscribe(
      (res) => {
        this.org_idOptions = (res || []).map((item: any) => ({
          value: item.No,                // 綁定值
          label: `${item.No}-${item.Name}`, // 顯示文字
          No: item.No,
          Name: item.Name
        }));
      },
    );
    this.dropdown.queryTblUser().subscribe((res) => {
      this.CRT_USR_NoOptions = (res || []).map((item: any) => ({
        value: item.No,               // 綁定值
        label: `${item.No}-${item.Name}`, // 顯示文字
        No: item.No,
        Name: item.Name
      }));
    });
    this.dropdown.queryTALPORDERM_DropDownList().subscribe((res) => {
      this.pod_noOptions = (res || []).map((item: any) => ({
        value: item.No,
        label: `${item.No}-${item.Name}`
      }));
    });

  }

  onSubmit(frm: FormGroup) {
    const formValue = frm.value;
    const payload: any = { ...formValue };

    // 專櫃編號：MultiSelect 綁的是 talent_id，需要轉成後端要的 tlt_no
    if (Array.isArray(payload.tlt_noList) && payload.tlt_noList.length) {
      payload.tlt_noList = payload.tlt_noList
        .map((val: any) => {
          const match = this.tlt_noOptions.find(opt =>
            opt?.value === val || opt?.['No'] === val || opt?.['tlt_no'] === val
          );
          return match?.['No'] ?? val;
        })
        .filter((val: any) => val !== null && val !== undefined && val !== '');
    }

    // 分頁欄位：後端使用 pageSize/pageIndex/Offset
    const pageSize = Number(formValue.pageSize ?? 20);
    const pageIndex = Number(formValue.pageIndex ?? 1);
    payload.pageSize = pageSize;
    payload.pageIndex = pageIndex;
    payload.Offset = (pageIndex - 1) * pageSize;

    if (!Array.isArray(payload.SortBy) || !payload.SortBy.length) {
      payload.SortBy = [{ field: 'tlt_no', order: 1 }];
    }

    // 給可能使用的 OrderBy
    if (!payload.OrderBy && payload.SortBy[0]?.field) {
      payload.OrderBy = payload.SortBy[0].field;
    }
    // 若 tpy_date 有值且為 Date，轉成 yyyy-MM-dd 字串
    if (payload.tpy_date instanceof Date) {
      const yyyy = payload.tpy_date.getFullYear();
      const mm = String(payload.tpy_date.getMonth() + 1).padStart(2, '0');
      const dd = String(payload.tpy_date.getDate()).padStart(2, '0');
      payload.tpy_date = `${yyyy}-${mm}-${dd}`;
    }
    // 若 tpy_YYYYMM 有值且為 Date，轉成 yyyymm 字串
    if (payload.tpy_YYYYMM instanceof Date) {
      const yyyy = payload.tpy_YYYYMM.getFullYear();
      const mm = String(payload.tpy_YYYYMM.getMonth() + 1).padStart(2, '0');
      payload.tpy_YYYYMM = `${yyyy}${mm}`;
    } else if (typeof payload.tpy_YYYYMM === 'string') {
      // 如果是像 2026-01 或 2026/01 或 202601 等字串，嘗試轉為 yyyymm
      const s = String(payload.tpy_YYYYMM).replace(/[^0-9]/g, '');
      if (s.length === 6) {
        payload.tpy_YYYYMM = `${s.substring(0, 4)}${s.substring(4, 6)}`;
      }
    }
    this.loading = true;
    this.tls2d010Service.queryTLS2D010(payload).subscribe({
next: (res) => {
  this.data = res?.Data || [];

  this.totalRecords =
    res?.TotalCount ?? res?.Total ?? res?.TotalRecords ?? this.data.length;

  // 取得後端全部符合查詢條件的未稅扣款總額
  this.totalAmount = Number(res?.TotalAmount ?? 0);

  // 提供共用表格 Footer 使用
  this.footerData = {
    tpy_net: this.totalAmount
  };

  this.queryStateService.setQueryState(this.ProgNo, frm.getRawValue());
},
      complete: () => {
        this.loading = false;
      }
    });
  }
  setCounterType(row: any) {
    return { ...row, type: 'counter' };
  }
  onDelete(selectedItems: any[]): void {
    if (!selectedItems || selectedItems.length === 0) {
      alert('請先選擇要刪除的項目');
      return;
    }

    const idList = selectedItems.map((item: any) => item.id);

    this.messageService.confirm({
      message: `確定要刪除 ${idList.length} 筆資料嗎？`,
      header: '刪除確認',
      icon: 'pi pi-exclamation-triangle',
      accept: () => {
        this.loading = true;
        this.tls2d010Service.deleteTLS2D010({ idList })
          .pipe(untilDestroyed(this), finalize(() => (this.loading = false)))
          .subscribe({
            next: () => {
              this.messageService.successBubble('刪除成功');
              this.onSubmit(this.queryForm);
            },
          });
      },
      reject: () => {
        // 使用者取消刪除，不做任何事
      }
    });
  }
  btnLoading = false;
  excelLoading = false;
  downloadTemplate() {
    const export$ = this.tls2d010Service.downloadTLS2D010Template();
    this.fileExportService.executeFileExport(export$.pipe(untilDestroyed(this)), '.xlsx', (isLoading) => this.btnLoading = isLoading).subscribe();
  }

  /** 匯入 Excel 並產生錯誤檔 */
  onImportExcel(event: FileSelectEvent) {
    const file = event.files[0];
    const formData = new FormData();
    formData.append('file', file);
    this.excelLoading = true;
    this.tls2d010Service.uploadExcel(formData)
      .pipe(untilDestroyed(this), finalize(() => (this.excelLoading = false)))
      .subscribe({
        next: (res) => {
          const data = res?.Data;

          if (data) {
            if (data.ErrorFilePath) {
              // 有錯誤檔：顯示錯誤提示
              this.messageService.errorBubble(`部分資料匯入失敗，請下載錯誤檔檢查`);
              // 自動下載錯誤檔
              this.downloadErrorFile(data.ErrorFilePath);
            } else if (data.Success === false) {
              // 匯入失敗但沒有錯誤檔：直接顯示錯誤訊息
              const backendMessage = res?.Message || '';
              const errorDetail = Array.isArray(data.Errors) && data.Errors.length
                ? data.Errors.join('\n')
                : '';
              const finalMessage = backendMessage || errorDetail || '匯入失敗，請聯絡系統管理員';
              this.messageService.errorBubble(finalMessage);
            } else {
              // 成功：顯示成功筆數並重新查詢
              this.messageService.infoBubble(`匯入成功，筆數：${data.SuccessCount}`);
              this.onSubmit(this.queryForm);
            }
          }
        },
      });
  }
  handleFileSelect(event: any) {
    const file = event.target.files[0];
    if (!file) return;

    // 準備上傳資料
    const formValue: any = { ...this.deleteForm.value };
    const formData = new FormData();
    let yyyymm = '';
    if (formValue.tpy_YYYYMM instanceof Date) {
      const yyyy = formValue.tpy_YYYYMM.getFullYear();
      const mm = String(formValue.tpy_YYYYMM.getMonth() + 1).padStart(2, '0');
      yyyymm = `${yyyy}${mm}`;
    } else if (typeof formValue.tpy_YYYYMM === 'string') {
      yyyymm = String(formValue.tpy_YYYYMM).replace(/[^0-9]/g, '');
    }
    formData.append('tpy_YYYYMM', yyyymm);
    if (Array.isArray(formValue.tlt_floorList)) {
      formValue.tlt_floorList.forEach((floor: string) => {
        formData.append('tlt_floorList', floor);
      });
    }
    formData.append('CRT_USR_No', formValue.CRT_USR_No || '');
    formData.append('file', file);

    this.excelLoading = true;
    this.tls2d010Service.uploadExcel(formData)
      .pipe(untilDestroyed(this), finalize(() => {
        this.excelLoading = false;
        this.fileInput.nativeElement.value = '';
        this.deleteForm.reset();
      }))
      .subscribe({
        next: (res) => {
          const data = res?.Data;

          if (data) {
            if (data.ErrorFilePath) {
              // 有錯誤檔：顯示錯誤提示
              this.messageService.errorBubble(`部分資料匯入失敗，請下載錯誤檔檢查`);
              // 自動下載錯誤檔
              this.downloadErrorFile(data.ErrorFilePath);
            } else if (data.Success === false) {
              // 匯入失敗但沒有錯誤檔：直接顯示錯誤訊息
              const backendMessage = res?.Message || '';
              const errorDetail = Array.isArray(data.Errors) && data.Errors.length
                ? data.Errors.join('\n')
                : '';
              const finalMessage = backendMessage || errorDetail || '匯入失敗，請聯絡系統管理員';
              this.messageService.errorBubble(finalMessage);
            } else {
              // 成功：顯示成功筆數並重新查詢
              this.messageService.infoBubble(`匯入成功，筆數：${data.SuccessCount}`);
              this.onSubmit(this.queryForm);
            }
          }
        },
      });
  }

  /** 自動下載錯誤檔 */
  downloadErrorFile(filePath: string) {
    globalThis.open(`${environment.ApiUrl}/${filePath}`, '_blank');
  }

  openImportDialog() {
    this.dialogVisible = true;
  }

  onSaveDialog(): void {
    if (this.deleteForm.invalid) {
      this.deleteForm.markAllAsTouched();
      this.messageService.errorBubble('請填寫完整必填欄位');
      return;
    }
    this.messageService.confirm({
      header: '刪除確認',
      message: '系統會先刪除資料再轉入，是否確認執行?',
      accept: () => {
        console.log('刪除資料並匯入新資料');
        this.dialogVisible = false;
        this.fileInput.nativeElement.click();
      }
    });
  }

  onDialogClose(visible: boolean): void {
    this.dialogVisible = visible;
    this.deleteForm.reset();
  }
}

