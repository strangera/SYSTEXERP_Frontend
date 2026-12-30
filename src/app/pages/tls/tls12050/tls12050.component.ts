import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { TableReportComponent } from '@shared/components/table-report/table-report.component';
import { AccordionModule } from 'primeng/accordion';
import { ImageModule } from 'primeng/image';

import { environment } from 'src/environments/environment';
import { MapPolygonPoint, MapPolygonRow, TLS11030Service } from '../../../service/api/tls/tls11030.service';
import { QueryTLS12050Request, TLS12050Detail, TLS12050Service, TLS12050Summary } from '../../../service/api/tls/tls12050.service';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { BasicQueryPageComponent } from '../../../shared/componentextends/basic-qpage/basic-query-page.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { DropdownComponent } from '../../../shared/components/dropdown/dropdown.component';
import { ReportColumn } from '../tls2f010-cru/tls2f010-table-report.model';

interface PolyLocDetail {
  /** 位置編號；合併櫃為多個編號以「、」串接 */
  no: string;
  brand: string;
  status: string;
}

interface ParsedPolygon {
  locationNo: string;
  nos: string[];
  locDetails: PolyLocDetail[];
  svgPoints: string;
  cx: number;
  cy: number;
  fillColor: string;
  strokeColor: string;
}

interface StatusStat {
  label: string;
  color: string;
  value: string;
}

const PROGRESS_ALL = '全部';

@Component({
  selector: 'app-tls12050',
  templateUrl: './tls12050.component.html',
  styleUrls: ['./tls12050.component.scss'],
  standalone: true,
  imports: [
    CommonModule,
    MenubarComponent,
    ButtonComponent,
    DropdownComponent,
    ReactiveFormsModule,
    AccordionModule,
    TranslateModule,
    ImageModule,
    TableReportComponent
  ],
})
export class TLS12050Component extends BasicQueryPageComponent<TLS12050Detail> implements OnInit {
  private readonly tls12050Service = inject(TLS12050Service);
  private readonly tls11030Service = inject(TLS11030Service);
  private readonly destroyRef = inject(DestroyRef);

  @ViewChild(TableReportComponent) private readonly tableReport?: TableReportComponent;

  private readonly STATUS_FILL: Record<string, string> = {
    '閒置': 'rgba(170,170,170,0.5)',
    '洽談中': 'rgba(255,153,153,0.65)',
    '意願書': 'rgba(255,204,0,0.65)',
    '要約書': 'rgba(255,102,0,0.65)',
    '契約書': 'rgba(51,153,255,0.55)',
    '停用': 'rgba(204,204,204,0.3)',
  };

  private readonly STATUS_STROKE: Record<string, string> = {
    '閒置': '#888888',
    '洽談中': '#cc3333',
    '意願書': '#cc9900',
    '要約書': '#cc4400',
    '契約書': '#1a66cc',
    '停用': '#aaaaaa',
  };

  queryForm = this.formBuilder.group({
    building_no: ['A'],
    FLOOR_NO: ['1F'],
  });

  dropdown1 = [
    { label: 'A1', value: 'A' },
    { label: 'A2', value: 'B' }
  ];

  private readonly FLOORS_A1 = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'].map(f => ({ label: f, value: f }));
  private readonly FLOORS_A2 = [...this.FLOORS_A1, ...['7F', '8F', '9F'].map(f => ({ label: f, value: f }))];
  dropdown2 = this.FLOORS_A1;

  // 檢視進度：篩選平面圖色塊與下方明細，不影響總計與佔比
  progressControl = new FormControl<string | null>(PROGRESS_ALL);
  progressOptions = [PROGRESS_ALL, '閒置中', '洽談中', '意願書階段', '要約書階段', '契約書階段']
    .map(v => ({ label: v, value: v }));

  columns: ReportColumn[] = [
    { field: 'LOCATION_No', header: '位置編號', visible: true },
    { field: 'LOCATION_Status_Desc', header: '狀態', visible: true },
  ];

  blank = 'assets/images/blank.jpg';
  selectedImage?: string;
  selectedFloor = '';
  selectedbuilding_no = '';
  All_Count = 0;
  data: TLS12050Detail[] = [];
  private allDetails: TLS12050Detail[] = [];
  totalRecords = 0;
  lastQuery: QueryTLS12050Request | null = null;
  statusStats: StatusStat[] = this.buildStatusStats(undefined);

  parsedPolygons: ParsedPolygon[] = [];
  visiblePolygons: ParsedPolygon[] = [];
  private rawPolygons: MapPolygonRow[] = [];

  mouseX = 0;
  mouseY = 0;
  markerLeft = 0;
  markerTop = 0;
  markerBottom = 0;
  markerVisible = false;

  hoveredPoly: ParsedPolygon | null = null;
  tooltipX = 0;
  tooltipY = 0;

  onPolyHover(e: MouseEvent, poly: ParsedPolygon): void {
    this.hoveredPoly = poly;
    this.tooltipX = e.clientX + 14;
    this.tooltipY = e.clientY - 10;
  }

  onPolyMove(e: MouseEvent): void {
    if (this.hoveredPoly) {
      this.tooltipX = e.clientX + 14;
      this.tooltipY = e.clientY - 10;
    }
  }

  onPolyLeave(): void {
    this.hoveredPoly = null;
  }

  ngOnInit(): void {
    this.initializePage('TLS12050', 'tls/tls12050cru', this.queryForm, (form) => this.onSubmit(form));
    this.queryForm.get('building_no')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.triggerImageUpdate());
    this.queryForm.get('FLOOR_NO')?.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.triggerImageUpdate());
    this.progressControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        // 沿用使用者目前的排序，避免切換檢視進度後排序被重設
        const sortMeta = this.tableReport?.dt?.multiSortMeta;
        if (this.lastQuery && sortMeta?.length) {
          this.lastQuery = { ...this.lastQuery, SortBy: sortMeta.map(s => ({ field: s.field, order: s.order })) };
        }
        this.applyProgressFilter();
      });
    this.triggerImageUpdate();
  }

  onImageError(event: Event): void {
    const imgElement = event.target as HTMLImageElement;
    imgElement.src = this.blank;
  }

  triggerImageUpdate(): void {
    const category = this.queryForm.get('building_no')?.value;
    const floor = this.queryForm.get('FLOOR_NO')?.value;
    this.dropdown2 = category === 'B' ? this.FLOORS_A2 : this.FLOORS_A1;
    if (floor && !this.dropdown2.some(opt => opt.value === floor)) {
      // 例：A2 的 9F 切到 A1；改回 1F 會再觸發一次本方法
      this.queryForm.controls.FLOOR_NO.setValue('1F');
      return;
    }
    if (category && floor) {
      this.fetchImageAndStats(this.queryForm);
    }
  }

  readonly queryTableData = (payload: QueryTLS12050Request) => {
    const request = this.buildQueryPayload(payload);
    return this.tls12050Service.queryTLS12050Details(request);
  };

  private buildQueryPayload(formValue?: Partial<QueryTLS12050Request>): QueryTLS12050Request {
    const currentValue = this.queryForm.getRawValue();
    return {
      building_no: formValue?.building_no ?? currentValue.building_no ?? '',
      FLOOR_NO: formValue?.FLOOR_NO ?? currentValue.FLOOR_NO ?? '',
      PageSize: formValue?.PageSize ?? formValue?.pageSize ?? 999,
      PageIndex: formValue?.PageIndex ?? formValue?.pageIndex ?? 1,
      OrderBy: formValue?.OrderBy ?? '',
      Offset: formValue?.Offset ?? 0,
      SortBy: formValue?.SortBy ?? [{ field: 'LOCATION_No', order: 1 }]
    };
  }

  private applySummary(summary: TLS12050Summary | undefined, payload: QueryTLS12050Request, details: TLS12050Detail[]): void {
    const imgPath = summary?.Image_Url
      ? `${environment.ApiUrl}/${summary.Image_Url}?t=${Date.now()}`
      : this.blank;
    const total = summary?.All_Count ?? 0;

    this.selectedImage = imgPath;
    this.selectedFloor = String(payload.FLOOR_NO ?? '');
    this.selectedbuilding_no = String(payload.building_no ?? '');
    this.All_Count = total;
    this.statusStats = this.buildStatusStats(summary);
    this.allDetails = details;
    this.lastQuery = payload;
    this.applyProgressFilter();
  }

  private buildStatusStats(summary: TLS12050Summary | undefined): StatusStat[] {
    const total = summary?.All_Count ?? 0;
    return [
      { label: '閒置中', color: '#aaaaaa', value: this.formatStat(summary?.Idle ?? 0, total) },
      { label: '洽談中', color: '#ff9999', value: this.formatStat(summary?.Under_Negotiation ?? 0, total) },
      { label: '意願書階段', color: '#ffcc00', value: this.formatStat(summary?.LOO_Status ?? 0, total) },
      { label: '要約書階段', color: '#ff6600', value: this.formatStat(summary?.LOA_Status ?? 0, total) },
      { label: '契約書階段', color: '#3399ff', value: this.formatStat(summary?.Contract_Status ?? 0, total) },
    ];
  }

  private applyProgressFilter(): void {
    const progress = this.progressControl.value;
    const matches = (status: string) => !progress || progress === PROGRESS_ALL || status === progress;
    this.data = this.allDetails.filter(d => d.Is_Counted && matches(d.LOCATION_Status_Desc));
    this.totalRecords = this.data.length;
    this.visiblePolygons = this.parsedPolygons.filter(p => p.locDetails.some(l => matches(l.status)));
    this.hoveredPoly = null;
  }

  fetchImageAndStats(frm: FormGroup): void {
    const payload = this.buildQueryPayload(frm.getRawValue());
    this.loading = true;
    this.tls12050Service.queryTLS12050Details(payload)
      .pipe(this.withLoading(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => {
          this.applySummary(stats.Summary, payload, stats.Data ?? []);
          this.queryStateService.setQueryState(this.ProgNo, payload);
          this.loadPolygons(payload.building_no ?? '', payload.FLOOR_NO ?? '');
        },
      });
  }

  private loadPolygons(buildingNo: string, floorNo: string): void {
    this.tls11030Service.getMapPolygons(buildingNo, floorNo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.rawPolygons = res.Data ?? [];
          this.rebuildPolygons();
        },
        error: () => {
          this.rawPolygons = [];
          this.rebuildPolygons();
        },
      });
  }

  private rebuildPolygons(): void {
    if (!this.rawPolygons.length) {
      this.parsedPolygons = [];
      this.visiblePolygons = [];
      return;
    }
    const detailMap = new Map(this.allDetails.map(d => [d.LOCATION_No, d]));
    const STATUS_PRIORITY = ['契約書', '要約書', '意願書', '洽談中', '閒置中', '停用'];

    this.parsedPolygons = this.rawPolygons.map(row => {
      const pts: MapPolygonPoint[] = JSON.parse(row.map_points);
      const svgPoints = pts.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');

      const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const bboxW = maxX - minX;
      const bboxH = maxY - minY;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;

      // 支援逗號分隔的多位置編號
      const nos = row.LOCATION_No.split(',').map(n => n.trim()).filter(Boolean);
      const details = nos.map(no => detailMap.get(no)).filter((d): d is TLS12050Detail => !!d);

      // 取最高優先狀態
      const getKey = (d: TLS12050Detail) =>
        Object.keys(this.STATUS_FILL).find(k => d.LOCATION_Status_Desc.includes(k)) ?? '閒置';
      let colorKey = '閒置';
      for (const priority of STATUS_PRIORITY) {
        const matchKey = Object.keys(this.STATUS_FILL).find(k => priority.includes(k));
        if (matchKey && details.some(d => getKey(d) === matchKey)) {
          colorKey = matchKey;
          break;
        }
      }

      const locDetails = this.buildLocDetails(nos, detailMap);

      return {
        locationNo: row.LOCATION_No,
        nos,
        locDetails,
        svgPoints,
        cx,
        cy,
        fillColor: this.STATUS_FILL[colorKey],
        strokeColor: this.STATUS_STROKE[colorKey],
      };
    });
    this.applyProgressFilter();
  }

  /** tooltip 明細：同專櫃且同狀態的位置合併成一筆（含同樓層其他色塊的位置，例：湯姆熊歡樂世界） */
  private buildLocDetails(nos: string[], detailMap: Map<string, TLS12050Detail>): PolyLocDetail[] {
    const groups = new Map<string, { nos: Set<string>; brand: string; status: string }>();
    for (const no of nos) {
      const detail = detailMap.get(no);
      const status = detail?.LOCATION_Status_Desc ?? '閒置中';
      const key = `${detail?.tlt_no ?? ''}|${status}`;
      let group = groups.get(key);
      if (!group) {
        const sameTenant = detail?.tlt_no
          ? this.allDetails.filter(d => d.Is_Counted && d.tlt_no === detail.tlt_no && d.LOCATION_Status_Desc === status)
          : [];
        group = { nos: new Set(sameTenant.map(d => d.LOCATION_No)), brand: detail?.tlt_name ?? '', status };
        groups.set(key, group);
      }
      group.nos.add(no);
    }
    return [...groups.values()].map(g => ({ no: [...g.nos].join('、'), brand: g.brand, status: g.status }));
  }

  onSubmit(form: FormGroup): void {
    if (form.valid) {
      this.fetchImageAndStats(form);
    }
  }

  onExportExcel(): void {
    const payload: QueryTLS12050Request = {
      ...this.buildQueryPayload(),
      // 前端排序不會回寫查詢條件，直接以表格目前的順序匯出
      LOCATION_NoList: (this.tableReport?.data ?? this.data).map((d: TLS12050Detail) => d.LOCATION_No),
    };
    this.loading = true;
    this.tls12050Service.exportExcel(payload)
      .pipe(this.withLoading(), takeUntilDestroyed(this.destroyRef))
      .subscribe(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        a.href = url;
        a.download = `TLS12050_專櫃位置圖_${today}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  private formatStat(value: number, total: number): string {
    if (!total) return `0 / 0%`;
    const percent = ((value / total) * 100).toFixed(1);
    return `${value} / ${percent}%`;
  }

  get selectedBuildingLabel(): string {
    return this.dropdown1.find(opt => opt.value === this.selectedbuilding_no)?.label ?? this.selectedbuilding_no;
  }

  onImageMouseMove(event: MouseEvent, container?: HTMLElement): void {
    const el = container ?? (event.currentTarget as HTMLElement);
    if (!el) return;
    const img = el.querySelector('img') as HTMLImageElement | null;
    const rect = img ? img.getBoundingClientRect() : el.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const yFromTop = event.clientY - rect.top;
    const yFromBottom = rect.height - yFromTop;
    this.mouseX = Math.max(0, Math.min(Math.round(x), Math.round(rect.width)));
    this.mouseY = Math.max(0, Math.min(Math.round(yFromBottom), Math.round(rect.height)));
  }

  onImageMouseLeave(): void { /* keep last coordinate on leave */ }

  onImageClick(event: MouseEvent, container?: HTMLElement): void {
    const el = container ?? (event.currentTarget as HTMLElement);
    if (!el) return;
    const img = el.querySelector('img') as HTMLImageElement | null;
    const rect = img ? img.getBoundingClientRect() : el.getBoundingClientRect();
    const x = Math.round(event.clientX - rect.left);
    const yFromTop = Math.round(event.clientY - rect.top);
    const yFromBottom = Math.round(rect.height - yFromTop);
    this.markerLeft = Math.max(0, Math.min(x, Math.round(rect.width)));
    this.markerTop = Math.max(0, Math.min(yFromTop, Math.round(rect.height)));
    this.markerBottom = Math.max(0, Math.min(yFromBottom, Math.round(rect.height)));
    this.markerVisible = true;
  }

  onImageKeyboardSelect(container: HTMLElement): void {
    const img = container.querySelector('img') as HTMLImageElement | null;
    const rect = img ? img.getBoundingClientRect() : container.getBoundingClientRect();
    const x = Math.round(rect.width / 2);
    const yFromTop = Math.round(rect.height / 2);
    const yFromBottom = Math.round(rect.height - yFromTop);
    this.markerLeft = x;
    this.markerTop = yFromTop;
    this.markerBottom = yFromBottom;
    this.markerVisible = true;
  }
}
