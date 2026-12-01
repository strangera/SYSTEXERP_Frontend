import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface TemplateFileItem {
  id: number;
  store_type: string;   // '1'=專櫃 '2'=自營 '3'=臨時櫃
  is_renewal: string;   // 'N'=新約 'R'=續約
  file_type: string;    // 'W'=Word 'P'=PDF
  file_name: string;
  upd_date: string | null;
  upd_usr: string | null;
  display_name: string; // 後端組好的顯示名稱
}

export interface ContractSearchItem {
  talent_id: number;
  tlt_no: string;
  tlt_name: string;
  apply_no: string;
  contract_no: string;
  contract_subno: string;
}

export interface ContractBookmarkItem {
  label: string;
  bookmarkName: string;
  value: string;
  /**
   * raw=TLTTALENT 原始欄位 computed=系統計算（與列印同一套邏輯）
   * table=動態表格內容（每列「欄名：值」） unassigned=有費用但 APS1003 未設定 Print_Area（不會列印）
   */
  source: 'raw' | 'computed' | 'table' | 'unassigned';
}

export interface UploadTemplateRequest {
  store_type: string;
  is_renewal: string;
  file_type: string;
  file_name: string;
  file_data: string; // Base64
}

export interface TemplateFileDownload {
  FileData: string;
  FileName: string | null;
  ContentType: string;
}

interface ApiData<T> {
  Data: T | null;
}

@Injectable({ providedIn: 'root' })
export class TLS14050Service {
  private readonly apiUrl = environment.ApiUrl + '/TLS0000/TLS1000';
  private readonly http = inject(HttpClient);

  searchContracts(data: { tlt_name?: string; tlt_no?: string; apply_no?: string }): Observable<ApiData<ContractSearchItem[]>> {
    return this.http.post<ApiData<ContractSearchItem[]>>(`${this.apiUrl}/searchContracts`, data);
  }

  previewBookmarks(talent_id: number): Observable<ApiData<ContractBookmarkItem[]>> {
    return this.http.post<ApiData<ContractBookmarkItem[]>>(`${this.apiUrl}/previewBookmarks`, { talent_id });
  }

  getTLS14050List(): Observable<ApiData<TemplateFileItem[]>> {
    return this.http.post<ApiData<TemplateFileItem[]>>(`${this.apiUrl}/getTLS14050List`, {});
  }

  uploadTLS14050(data: UploadTemplateRequest): Observable<ApiData<unknown>> {
    return this.http.post<ApiData<unknown>>(`${this.apiUrl}/uploadTLS14050`, data);
  }

  downloadTLS14050Template(data: { store_type: string; is_renewal: string; file_type: string }): Observable<ApiData<TemplateFileDownload>> {
    return this.http.post<ApiData<TemplateFileDownload>>(`${this.apiUrl}/downloadTLS14050Template`, data);
  }
}
