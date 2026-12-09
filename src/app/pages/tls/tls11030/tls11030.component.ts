import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AfterViewInit, Component, DestroyRef, ElementRef, HostListener, inject, NgZone, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateModule } from '@ngx-translate/core';
import { ImageModule } from 'primeng/image';
import { MultiSelectModule } from 'primeng/multiselect';
import { environment } from 'src/environments/environment';
import { MapPolygonItem, MapPolygonPoint, TLS11030FloorRow, TLS11030Service } from '../../../service/api/tls/tls11030.service';
import { QueryTLS12050Request, TLS12050Detail, TLS12050Service } from '../../../service/api/tls/tls12050.service';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { MenubarComponent } from '../../../shared/components/menubar/menubar.component';
import { BasicQueryPageComponent } from '../../../shared/componentextends/basic-qpage/basic-query-page.component';

export interface MapShape {
  id: number;
  no: string;
  s: string;
  points: MapPolygonPoint[];  // percentage coords
}

const FILL: Record<string, string> = {
  '0': 'rgba(170,170,170,0.5)',  '1': 'rgba(255,153,153,0.65)',
  '2': 'rgba(255,204,0,0.65)',   '3': 'rgba(255,102,0,0.65)',
  '4': 'rgba(51,153,255,0.55)',  '5': 'rgba(204,204,204,0.3)',
};
const STROKE: Record<string, string> = {
  '0': '#888888', '1': '#cc3333', '2': '#cc9900', '3': '#cc4400', '4': '#1a66cc', '5': '#aaaaaa',
};
const STATUS_NAME: Record<string, string> = {
  '0': '閒置中', '1': '洽談中', '2': '意願書階段', '3': '要約書階段', '4': '契約書階段', '5': '停用',
};

@Component({
  selector: 'app-tls11030',
  templateUrl: './tls11030.component.html',
  styleUrls: ['./tls11030.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, MenubarComponent, ButtonComponent, ImageModule, TranslateModule, MultiSelectModule],
})
export class TLS11030Component extends BasicQueryPageComponent<TLS11030FloorRow> implements OnInit, AfterViewInit {
  private readonly service = inject(TLS11030Service);
  private readonly tls12050Service = inject(TLS12050Service);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  @ViewChild('floorImg') floorImgRef!: ElementRef<HTMLImageElement>;
  @ViewChild('svgOverlay') svgRef!: ElementRef<SVGElement>;
  @ViewChild('editorWrap') editorWrapRef!: ElementRef<HTMLDivElement>;

  // ── 清單模式 ──
  rows: TLS11030FloorRow[] = [];
  uploadingKey = '';

  // ── 編輯器模式 ──
  viewMode: 'list' | 'editor' = 'list';
  selectedFloor: TLS11030FloorRow | null = null;

  shapes: MapShape[] = [];
  draft: { x: number; y: number }[] = [];   // pixel coords during drawing
  mousePos: { x: number; y: number } | null = null;
  selId: number | null = null;
  drawMode: 'draw' | 'rect' | 'select' = 'draw';
  rectStart: { x: number; y: number } | null = null;
  nextId = 1;

  imgW = 0;
  imgH = 0;
  scale = 1;
  panX = 0;
  panY = 0;
  shiftDown = false;
  spaceDown = false;

  labelInput = '';
  labelInputList: string[] = [];
  showLabelPopup = false;
  pendingPts: MapPolygonPoint[] | null = null;

  propNo = '';
  propNoList: string[] = [];
  locationDetails: TLS12050Detail[] = [];

  isDraggingPt: { shapeId: number; ptIndex: number } | null = null;
  isDraggingShape: { shapeId: number; startClient: { x: number; y: number }; startPoints: MapPolygonPoint[]; moved: boolean } | null = null;
  isPanning = false;
  panStartClient = { x: 0, y: 0 };
  panStartXY = { x: 0, y: 0 };

  selIds: Set<number> = new Set();
  isRubberBanding = false;
  rubberStart: { x: number; y: number } | null = null;
  rubberEnd: { x: number; y: number } | null = null;
  isDraggingShapes: { startClient: { x: number; y: number }; startPointsMap: Map<number, MapPolygonPoint[]>; moved: boolean } | null = null;

  // expose to template
  readonly FILL = FILL;
  readonly STROKE = STROKE;
  readonly STATUS_NAME = STATUS_NAME;

  ngOnInit(): void {
    this.initializePage('TLS11030');
    this.loadList();
  }

  ngAfterViewInit(): void {
    // wheel 事件需要 passive:false，不能在 template 設定
    this.ngZone.runOutsideAngular(() => {
      document.addEventListener('mousemove', this.onDocMouseMove.bind(this));
      document.addEventListener('mouseup', this.onDocMouseUp.bind(this));
    });
  }

  // ════════════════════════
  //  清單相關
  // ════════════════════════
  loadList(): void {
    this.loading = true;
    this.service.queryTLS11030()
      .pipe(this.withLoading(), takeUntilDestroyed(this.destroyRef))
      .subscribe(res => { this.rows = res.Data ?? []; });
  }

  imageUrl(row: TLS11030FloorRow): string {
    return `${environment.ApiUrl}/${row.image_url}`;
  }

  rowKey(row: TLS11030FloorRow): string {
    return `${row.building_no}_${row.floor_no}`;
  }

  triggerUpload(row: TLS11030FloorRow): void {
    const input = document.getElementById(`file_${this.rowKey(row)}`) as HTMLInputElement;
    input?.click();
  }

  onFileSelected(event: Event, row: TLS11030FloorRow): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.uploadingKey = this.rowKey(row);
    this.loading = true;
    this.service.uploadFloorImage(row.building_no, row.floor_no, row.floor_desc, file)
      .pipe(this.withLoading(), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.messageService.successBubble('底圖上傳成功');
          this.uploadingKey = '';
          this.loadList();
        },
        error: () => { this.uploadingKey = ''; },
      });
    (event.target as HTMLInputElement).value = '';
  }

  // ════════════════════════
  //  進入 / 離開編輯模式
  // ════════════════════════
  openEditor(row: TLS11030FloorRow): void {
    this.selectedFloor = row;
    this.viewMode = 'editor';
    this.shapes = [];
    this.draft = [];
    this.selId = null;
    this.scale = 1; this.panX = 0; this.panY = 0;
    this.drawMode = 'draw';
  }

  closeEditor(): void {
    this.viewMode = 'list';
    this.selectedFloor = null;
    this.draft = [];
  }

  get floorImageUrl(): string {
    return this.selectedFloor ? this.imageUrl(this.selectedFloor) : '';
  }

  get editorTitle(): string {
    if (!this.selectedFloor) return '';
    return `${this.selectedFloor.building_label} ${this.selectedFloor.floor_desc}`;
  }

  onImgLoad(): void {
    const img = this.floorImgRef?.nativeElement;
    if (!img) return;
    this.imgW = img.naturalWidth || img.offsetWidth;
    this.imgH = img.naturalHeight || img.offsetHeight;
    this.loadPolygons();
    this.autoFitImage();

    this.ngZone.runOutsideAngular(() => {
      this.editorWrapRef?.nativeElement.addEventListener('wheel', (e: WheelEvent) => {
        e.preventDefault();
        this.ngZone.run(() => this.onWheel(e));
      }, { passive: false });
    });
  }

  autoFitImage(): void {
    const wrap = this.editorWrapRef?.nativeElement;
    if (!wrap || !this.imgW || !this.imgH) return;
    const ww = wrap.clientWidth;
    const wh = wrap.clientHeight;
    const newScale = Math.min(ww / this.imgW, wh / this.imgH) * 0.97;
    this.scale = newScale;
    this.panX = (ww - this.imgW * newScale) / 2;
    this.panY = (wh - this.imgH * newScale) / 2;
  }

  loadPolygons(): void {
    if (!this.selectedFloor) return;
    this.service.getMapPolygons(this.selectedFloor.building_no, this.selectedFloor.floor_desc)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        this.shapes = (res.Data ?? []).map(row => ({
          id: this.nextId++,
          no: row.LOCATION_No,
          s: '0',
          points: JSON.parse(row.map_points) as MapPolygonPoint[],
        }));
        this.loadRealStatuses();
      });
  }

  private loadRealStatuses(): void {
    if (!this.selectedFloor) return;
    const payload: QueryTLS12050Request = {
      building_no: this.selectedFloor.building_no,
      FLOOR_NO: this.selectedFloor.floor_desc,
      pageSize: 999,
      pageIndex: 1,
    };
    this.tls12050Service.queryTLS12050Details(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.locationDetails = res.Data ?? [];
          this.shapes = this.shapes.map(s => ({
            ...s,
            s: this.highestStatusAmong(this.nosOf(s)),
          }));
        },
      });
  }

  private descToStatusKey(desc: string): string {
    if (desc.includes('停用')) return '5';
    if (desc.includes('契約書')) return '4';
    if (desc.includes('要約書')) return '3';
    if (desc.includes('意願書')) return '2';
    if (desc.includes('洽談中')) return '1';
    return '0';
  }

  nosOf(shape: MapShape): string[] {
    return shape.no.split(',').map(n => n.trim()).filter(Boolean);
  }

  statusOf(no: string): string {
    const detail = this.locationDetails.find(d => d.LOCATION_No === no);
    return this.descToStatusKey(detail?.LOCATION_Status_Desc ?? '');
  }

  private highestStatusAmong(nos: string[]): string {
    const priority = ['4', '3', '2', '1', '0', '5'];
    const keys = nos.map(no => this.statusOf(no));
    return priority.find(p => keys.includes(p)) ?? '0';
  }

  get selectedShape(): MapShape | undefined {
    return this.selId !== null ? this.shapes.find(s => s.id === this.selId) : undefined;
  }

  // Global stroke width (still image-relative)
  get locStrokeW(): number { return Math.max(0.5, this.imgW / 2500) / this.scale; }

  // Per-shape font size — scales with the polygon's shorter bounding-box side
  fontSizeFor(shape: MapShape): number {
    const pts = shape.points.map(p => this.pctToPx(p));
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    const rows = this.nosOf(shape).length;
    const raw = Math.min(w, h) / (8 + rows * 2);
    return Math.max(9, Math.min(raw, 24)) / this.scale;
  }

  statusFontSizeFor(shape: MapShape): number {
    return this.fontSizeFor(shape) * 0.78;
  }

  labelOffsetYFor(shape: MapShape): number {
    return this.fontSizeFor(shape) * 0.6;
  }

  statusOffsetYFor(shape: MapShape): number {
    return this.fontSizeFor(shape) * 1.1;
  }

  // ════════════════════════
  //  座標工具
  // ════════════════════════
  private getImgCoords(e: MouseEvent): { x: number; y: number } {
    const img = this.floorImgRef?.nativeElement;
    if (!img) return { x: 0, y: 0 };
    const r = img.getBoundingClientRect();
    const displayScale = r.width / this.imgW;
    return {
      x: (e.clientX - r.left) / displayScale,
      y: (e.clientY - r.top) / displayScale,
    };
  }

  pxToPct(x: number, y: number): MapPolygonPoint {
    return {
      x: parseFloat((x / this.imgW * 100).toFixed(3)),
      y: parseFloat((y / this.imgH * 100).toFixed(3)),
    };
  }

  pctToPx(p: MapPolygonPoint): { x: number; y: number } {
    return { x: p.x / 100 * this.imgW, y: p.y / 100 * this.imgH };
  }

  polyStr(shape: MapShape): string {
    return shape.points.map(p => `${p.x / 100 * this.imgW},${p.y / 100 * this.imgH}`).join(' ');
  }

  centerOf(shape: MapShape): { x: number; y: number } {
    const pts = shape.points.map(p => this.pctToPx(p));
    const n = pts.length;
    // 幾何重心
    let area = 0, gcx = 0, gcy = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const cross = pts[i].x * pts[j].y - pts[j].x * pts[i].y;
      area += cross;
      gcx += (pts[i].x + pts[j].x) * cross;
      gcy += (pts[i].y + pts[j].y) * cross;
    }
    area /= 2;
    if (Math.abs(area) < 1e-10) {
      return { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n };
    }
    gcx /= (6 * area);
    gcy /= (6 * area);
    // bounding box 中心
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const bbcx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const bbcy = (Math.min(...ys) + Math.max(...ys)) / 2;
    // 兩者平均，避免幾何重心落在凹多邊形的空洞外
    return { x: (gcx + bbcx) / 2, y: (gcy + bbcy) / 2 };
  }

  handlePos(shape: MapShape, i: number): { x: number; y: number } {
    return this.pctToPx(shape.points[i]);
  }

  draftPolyStr(): string {
    return this.draft.map(p => `${p.x},${p.y}`).join(' ');
  }

  snapPos(raw: { x: number; y: number }): { x: number; y: number } {
    if (!this.shiftDown || this.draft.length === 0) return raw;
    const last = this.draft[this.draft.length - 1];
    const dx = Math.abs(raw.x - last.x), dy = Math.abs(raw.y - last.y);
    return dx < dy ? { x: last.x, y: raw.y } : { x: raw.x, y: last.y };
  }

  get snappedMouse(): { x: number; y: number } | null {
    if (!this.mousePos) return null;
    return this.snapPos(this.mousePos);
  }

  get rectPreview(): { x: number; y: number; w: number; h: number } | null {
    if (this.drawMode !== 'rect' || !this.rectStart || !this.mousePos) return null;
    const s = this.rectStart, m = this.mousePos;
    return { x: Math.min(s.x, m.x), y: Math.min(s.y, m.y), w: Math.abs(m.x - s.x), h: Math.abs(m.y - s.y) };
  }

  get rubberRect(): { x: number; y: number; w: number; h: number } | null {
    if (!this.isRubberBanding || !this.rubberStart || !this.rubberEnd) return null;
    const s = this.rubberStart, m = this.rubberEnd;
    return { x: Math.min(s.x, m.x), y: Math.min(s.y, m.y), w: Math.abs(m.x - s.x), h: Math.abs(m.y - s.y) };
  }

  get draftLines(): { x1: number; y1: number; x2: number; y2: number }[] {
    const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 1; i < this.draft.length; i++) {
      lines.push({ x1: this.draft[i-1].x, y1: this.draft[i-1].y, x2: this.draft[i].x, y2: this.draft[i].y });
    }
    return lines;
  }

  // ════════════════════════
  //  滑鼠事件（互動層）
  // ════════════════════════
  onLayerClick(e: MouseEvent): void {
    if (this.spaceDown || this.isPanning) return;

    if (this.drawMode === 'rect') {
      const pos = this.getImgCoords(e);
      if (!this.rectStart) {
        this.rectStart = pos;
      } else {
        const s = this.rectStart;
        this.draft = [
          { x: s.x, y: s.y }, { x: pos.x, y: s.y },
          { x: pos.x, y: pos.y }, { x: s.x, y: pos.y },
        ];
        this.rectStart = null;
        this.closeDraft();
      }
      return;
    }

    if (this.drawMode !== 'draw') return;
    const raw = this.getImgCoords(e);
    const pos = this.snapPos(raw);

    if (this.draft.length > 0) {
      const fp = this.draft[0];
      const displayScale = this.floorImgRef.nativeElement.getBoundingClientRect().width / this.imgW;
      if (Math.hypot(pos.x - fp.x, pos.y - fp.y) < 12 / (this.scale * displayScale)) {
        this.closeDraft(); return;
      }
    }
    this.draft = [...this.draft, pos];
  }

  onLayerMouseMove(e: MouseEvent): void {
    this.ngZone.run(() => {
      this.mousePos = this.getImgCoords(e);
    });
  }

  onShapeClick(shape: MapShape, e: MouseEvent): void {
    if (this.drawMode !== 'select') return;
    e.stopPropagation();
    this.selectShape(shape.id);
  }

  onSvgClick(e: MouseEvent): void {
    if (this.drawMode === 'select' && e.target === this.svgRef?.nativeElement) {
      this.deselect();
    }
  }

  onHandleMouseDown(e: MouseEvent, shapeId: number, ptIndex: number): void {
    e.stopPropagation();
    this.isDraggingPt = { shapeId, ptIndex };
    e.preventDefault();
  }

  onDocMouseMove(e: MouseEvent): void {
    if (this.isRubberBanding) {
      this.ngZone.run(() => { this.rubberEnd = this.getImgCoords(e); });
      return;
    }

    if (this.isDraggingShapes) {
      this.ngZone.run(() => {
        const img = this.floorImgRef?.nativeElement;
        if (!img) return;
        const r = img.getBoundingClientRect();
        const displayScale = r.width / this.imgW;
        const dsx = e.clientX - this.isDraggingShapes!.startClient.x;
        const dsy = e.clientY - this.isDraggingShapes!.startClient.y;
        if (!this.isDraggingShapes!.moved && Math.hypot(dsx, dsy) > 3) {
          this.isDraggingShapes = { ...this.isDraggingShapes!, moved: true };
        }
        const dpx = (dsx / displayScale) / this.imgW * 100;
        const dpy = (dsy / displayScale) / this.imgH * 100;
        this.shapes = this.shapes.map(s => {
          const startPts = this.isDraggingShapes!.startPointsMap.get(s.id);
          if (!startPts) return s;
          return {
            ...s,
            points: startPts.map(p => ({
              x: Math.max(0, Math.min(100, p.x + dpx)),
              y: Math.max(0, Math.min(100, p.y + dpy)),
            })),
          };
        });
      });
      return;
    }

    if (this.isDraggingPt) {
      this.ngZone.run(() => {
        const raw = this.getImgCoords(e);
        const pos = this.shiftDown ? this.snapForPt(this.isDraggingPt!.shapeId, this.isDraggingPt!.ptIndex, raw) : raw;
        const shape = this.shapes.find(s => s.id === this.isDraggingPt!.shapeId);
        if (!shape) return;
        const newPts = [...shape.points];
        newPts[this.isDraggingPt!.ptIndex] = this.pxToPct(
          Math.max(0, Math.min(this.imgW, pos.x)),
          Math.max(0, Math.min(this.imgH, pos.y)),
        );
        this.shapes = this.shapes.map(s => s.id === shape.id ? { ...s, points: newPts } : s);
      });
      return;
    }

    if (this.isDraggingShape) {
      this.ngZone.run(() => {
        const img = this.floorImgRef?.nativeElement;
        if (!img) return;
        const r = img.getBoundingClientRect();
        const displayScale = r.width / this.imgW;
        const dsx = e.clientX - this.isDraggingShape!.startClient.x;
        const dsy = e.clientY - this.isDraggingShape!.startClient.y;
        if (!this.isDraggingShape!.moved && Math.hypot(dsx, dsy) > 3) {
          this.isDraggingShape = { ...this.isDraggingShape!, moved: true };
        }
        const dpx = (dsx / displayScale) / this.imgW * 100;
        const dpy = (dsy / displayScale) / this.imgH * 100;
        const newPts = this.isDraggingShape!.startPoints.map(p => ({
          x: Math.max(0, Math.min(100, p.x + dpx)),
          y: Math.max(0, Math.min(100, p.y + dpy)),
        }));
        this.shapes = this.shapes.map(s =>
          s.id === this.isDraggingShape!.shapeId ? { ...s, points: newPts } : s
        );
      });
      return;
    }

    if (this.isPanning) {
      this.ngZone.run(() => {
        this.panX = this.panStartXY.x + (e.clientX - this.panStartClient.x);
        this.panY = this.panStartXY.y + (e.clientY - this.panStartClient.y);
      });
    }
  }

  onDocMouseUp(): void {
    if (this.isRubberBanding) this.ngZone.run(() => { this.finalizeRubberBand(); this.isRubberBanding = false; });
    if (this.isDraggingPt) this.ngZone.run(() => { this.isDraggingPt = null; });
    if (this.isDraggingShape) this.ngZone.run(() => { this.isDraggingShape = null; });
    if (this.isDraggingShapes) this.ngZone.run(() => { this.isDraggingShapes = null; });
    if (this.isPanning) this.ngZone.run(() => { this.isPanning = false; });
  }

  onShapeMouseDown(e: MouseEvent, shape: MapShape): void {
    if (this.drawMode !== 'select' || e.button !== 0) return;
    e.stopPropagation();

    if (this.selIds.has(shape.id) && this.selIds.size > 1) {
      const startPointsMap = new Map<number, MapPolygonPoint[]>();
      this.shapes.forEach(s => {
        if (this.selIds.has(s.id)) startPointsMap.set(s.id, s.points.map(p => ({ ...p })));
      });
      this.isDraggingShapes = { startClient: { x: e.clientX, y: e.clientY }, startPointsMap, moved: false };
      return;
    }

    this.selectShape(shape.id);
    this.isDraggingShape = {
      shapeId: shape.id,
      startClient: { x: e.clientX, y: e.clientY },
      startPoints: shape.points.map(p => ({ ...p })),
      moved: false,
    };
  }

  onCanvasMouseDown(e: MouseEvent): void {
    if (this.viewMode !== 'editor') return;
    if (e.button === 1 || (e.button === 0 && this.spaceDown)) {
      e.preventDefault();
      this.isPanning = true;
      this.panStartClient = { x: e.clientX, y: e.clientY };
      this.panStartXY = { x: this.panX, y: this.panY };
    } else if (e.button === 0 && this.drawMode === 'select' && !this.spaceDown) {
      const pos = this.getImgCoords(e);
      this.isRubberBanding = true;
      this.rubberStart = pos;
      this.rubberEnd = { ...pos };
      this.selId = null;
      this.selIds = new Set();
    }
  }

  private snapForPt(shapeId: number, pi: number, pos: { x: number; y: number }): { x: number; y: number } {
    const shape = this.shapes.find(s => s.id === shapeId);
    if (!shape || shape.points.length < 2) return pos;
    const ref = this.pctToPx(shape.points[(pi + 1) % shape.points.length]);
    const dx = Math.abs(pos.x - ref.x), dy = Math.abs(pos.y - ref.y);
    return dx < dy ? { x: ref.x, y: pos.y } : { x: pos.x, y: ref.y };
  }

  // ════════════════════════
  //  縮放
  // ════════════════════════
  onWheel(e: WheelEvent): void {
    const wrap = this.editorWrapRef?.nativeElement.getBoundingClientRect();
    if (!wrap) return;
    const cx = e.clientX - wrap.left;
    const cy = e.clientY - wrap.top;
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    const newScale = Math.max(0.3, Math.min(5, this.scale + delta));
    const ratio = newScale / this.scale;
    this.panX = cx - ratio * (cx - this.panX);
    this.panY = cy - ratio * (cy - this.panY);
    this.scale = newScale;
  }

  zoomIn(): void  { this.applyZoomDelta(+0.2); }
  zoomOut(): void { this.applyZoomDelta(-0.2); }
  resetZoom(): void { this.autoFitImage(); }
  get zoomLabel(): string { return Math.round(this.scale * 100) + '%'; }

  private applyZoomDelta(delta: number): void {
    const wrap = this.editorWrapRef?.nativeElement;
    if (!wrap) return;
    const cx = wrap.clientWidth / 2, cy = wrap.clientHeight / 2;
    const newScale = Math.max(0.3, Math.min(5, this.scale + delta));
    const ratio = newScale / this.scale;
    this.panX = cx - ratio * (cx - this.panX);
    this.panY = cy - ratio * (cy - this.panY);
    this.scale = newScale;
  }

  get transformStyle(): string {
    return `translate(${this.panX}px,${this.panY}px) scale(${this.scale})`;
  }

  // ════════════════════════
  //  繪製操作
  // ════════════════════════
  setDrawMode(m: 'draw' | 'rect' | 'select'): void {
    if (this.draft.length) this.cancelDraw();
    this.rectStart = null;
    this.drawMode = m;
    if (m !== 'select') this.deselect();
  }

  private closeDraft(): void {
    if (this.draft.length < 3) {
      this.messageService.warnBubble('至少需要 3 個點才能閉合多邊形');
      return;
    }
    this.pendingPts = this.draft.map(p => this.pxToPct(p.x, p.y));
    this.draft = [];
    this.labelInput = '';
    this.showLabelPopup = true;
  }

  cancelDraw(): void {
    this.draft = [];
    this.mousePos = null;
    this.rectStart = null;
  }

  undoLastPoint(): void {
    if (this.draft.length) this.draft = this.draft.slice(0, -1);
  }

  confirmLabel(): void {
    const nos = this.locationDetails.length > 0
      ? this.labelInputList
      : this.labelInput.trim().toUpperCase().replace(/\s*,\s*/g, ',').split(',').map(n => n.trim()).filter(Boolean);
    if (!nos.length || !this.pendingPts) return;
    const no = nos.join(',');
    this.showLabelPopup = false;
    const statusKey = this.highestStatusAmong(nos);
    this.shapes = [...this.shapes, { id: this.nextId++, no, s: statusKey, points: this.pendingPts }];
    this.pendingPts = null;
    this.labelInputList = [];
    this.labelInput = '';
    this.selectShape(this.shapes[this.shapes.length - 1].id);
    this.drawMode = 'draw';
  }

  cancelLabel(): void {
    this.showLabelPopup = false;
    this.pendingPts = null;
    this.labelInputList = [];
    this.labelInput = '';
  }

  // ════════════════════════
  //  選取 / 刪除 / 套用
  // ════════════════════════
  selectShape(id: number): void {
    this.selId = id;
    this.selIds = new Set();
    const s = this.shapes.find(sh => sh.id === id);
    if (s) { this.propNo = s.no; this.propNoList = this.nosOf(s); }
    if (this.drawMode === 'draw') this.drawMode = 'select';
  }

  deselect(): void {
    this.selId = null;
    this.selIds = new Set();
  }

  private finalizeRubberBand(): void {
    if (!this.rubberStart || !this.rubberEnd) { this.rubberStart = null; this.rubberEnd = null; return; }
    const x1 = Math.min(this.rubberStart.x, this.rubberEnd.x);
    const y1 = Math.min(this.rubberStart.y, this.rubberEnd.y);
    const x2 = Math.max(this.rubberStart.x, this.rubberEnd.x);
    const y2 = Math.max(this.rubberStart.y, this.rubberEnd.y);
    if (x2 - x1 < 4 && y2 - y1 < 4) { this.rubberStart = null; this.rubberEnd = null; return; }

    const selected = this.shapes.filter(shape => {
      const pts = shape.points.map(p => this.pctToPx(p));
      const sxs = pts.map(p => p.x), sys = pts.map(p => p.y);
      return !(Math.max(...sxs) < x1 || Math.min(...sxs) > x2 || Math.max(...sys) < y1 || Math.min(...sys) > y2);
    });

    if (selected.length === 1) {
      this.selectShape(selected[0].id);
    } else if (selected.length > 1) {
      this.selId = null;
      this.selIds = new Set(selected.map(s => s.id));
    }
    this.rubberStart = null;
    this.rubberEnd = null;
  }

  removePropNo(no: string): void {
    this.propNoList = this.propNoList.filter(n => n !== no);
    this.applyProps();
  }

  deleteSelected(): void {
    if (this.selId !== null) {
      this.shapes = this.shapes.filter(s => s.id !== this.selId);
      this.selId = null;
    } else if (this.selIds.size > 0) {
      this.shapes = this.shapes.filter(s => !this.selIds.has(s.id));
      this.selIds = new Set();
    }
  }

  deleteShape(id: number): void {
    this.shapes = this.shapes.filter(s => s.id !== id);
    if (this.selId === id) this.selId = null;
  }

  duplicateSelected(): void {
    if (this.selId === null) return;
    const src = this.shapes.find(s => s.id === this.selId);
    if (!src) return;
    const offset = 1.5; // 1.5% 偏移，讓複製的不完全疊在原本上
    const newShape: MapShape = {
      id: this.nextId++,
      no: src.no,
      s: src.s,
      points: src.points.map(p => ({
        x: Math.min(100, p.x + offset),
        y: Math.min(100, p.y + offset),
      })),
    };
    this.shapes = [...this.shapes, newShape];
    this.selectShape(newShape.id);
    this.drawMode = 'select';
  }

  applyProps(): void {
    if (this.selId === null) return;
    const nos = this.locationDetails.length > 0
      ? this.propNoList
      : this.propNo.trim().toUpperCase().replace(/\s*,\s*/g, ',').split(',').map(n => n.trim()).filter(Boolean);
    if (!nos.length) return;
    const no = nos.join(',');
    const statusKey = this.highestStatusAmong(nos);
    this.shapes = this.shapes.map(s => s.id === this.selId ? { ...s, no, s: statusKey } : s);
  }

  // ════════════════════════
  //  儲存
  // ════════════════════════
  savePolygons(): void {
    if (!this.selectedFloor) return;
    const allNos = this.shapes.flatMap(s => this.nosOf(s));
    const duplicates = [...new Set(allNos.filter((no, i) => allNos.indexOf(no) !== i))];
    if (duplicates.length > 0) {
      this.messageService.warnBubble(`重複的位置編號：${duplicates.join(', ')}，請修正後再儲存`);
      return;
    }
    this.loading = true;
    const polygons: MapPolygonItem[] = this.shapes.map(s => ({
      LOCATION_No: s.no,
      points: s.points,
    }));
    this.service.saveMapPolygons(
      this.selectedFloor.building_no, this.selectedFloor.floor_desc, polygons)
      .pipe(this.withLoading(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.messageService.successBubble('多邊形座標儲存成功');
      });
  }

  // ════════════════════════
  //  鍵盤
  // ════════════════════════
  @HostListener('document:keydown', ['$event'])
  onKeyDown(e: KeyboardEvent): void {
    if (this.viewMode !== 'editor') return;
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    this.shiftDown = e.shiftKey;
    if (e.key === ' ') { e.preventDefault(); this.spaceDown = true; return; }
    if (e.key === 'Shift') return;
    if (e.key === 'Enter' && this.draft.length >= 3) { e.preventDefault(); this.closeDraft(); }
    if (e.key === 'Escape') { this.cancelDraw(); this.deselect(); this.showLabelPopup = false; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (this.selId !== null || this.selIds.size > 0)) this.deleteSelected();
    if (e.ctrlKey && e.key === 'z') { e.preventDefault(); this.undoLastPoint(); }
    if (e.ctrlKey && e.key === 'c') { e.preventDefault(); this.duplicateSelected(); return; }
    if (e.key === 'd' || e.key === 'D') { e.preventDefault(); this.setDrawMode('draw'); }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); this.setDrawMode('rect'); }
    if (e.key === 'v' || e.key === 'V') { e.preventDefault(); this.setDrawMode('select'); }
  }

  @HostListener('document:keyup', ['$event'])
  onKeyUp(e: KeyboardEvent): void {
    if (e.key === 'Shift') this.shiftDown = false;
    if (e.key === ' ') this.spaceDown = false;
  }
}
