import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { ApiResponse } from '@shared/utils/rxjs-operators/validate-api-response';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ErrorHandlerService } from '../../../core/services/error-handler.service';
import { OnlineTLS2B030Request, PayTypeItem, TLS2B030Request, TLS2B030Row } from '../../../pages/tls/tls2b030/tls2b030.model';

@Injectable({ providedIn: 'root' })
export class TLS2B030Service {
  private apiUrl = `${environment.ApiUrl}/TLS0000/TLS2000`;

  constructor(
    private http: HttpClient,
    private errorHandler: ErrorHandlerService
  ) { }

  queryTLS2B030(body: TLS2B030Request): Observable<ApiResponse<TLS2B030Row[]>> {
    return this.http.post<ApiResponse<TLS2B030Row[]>>(`${this.apiUrl}/queryTLS2B030`, body);
  }

  /** 取 SYS1000(FIN_PAY_Type) 清單，動態建欄用 */
  getPayTypes(): Observable<PayTypeItem[]> {
    const url = `${environment.ApiUrl}/querySYS1000_DropDownList`;
    return this.http
      .post<ApiResponse<PayTypeItem[]>>(url, { SYS_Type: 'FIN_PAY_Type' })
      .pipe(map(res => (res?.Status === '0000' ? (res?.Data ?? []) : [])));
  }

  /** 網路對帳：依年月 + 勾選收銀機號產 PDF/JPG 存至指定路徑 */
  onlineTLS2B030(body: OnlineTLS2B030Request): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.apiUrl}/onlineTLS2B030`, body);
  }

  /** ✅ 匯出 Excel：沿用查詢條件，不傳 pageIndex/pageSize */
  exportTLS2B030Excel(body: any): Observable<HttpResponse<Blob>> {
    return this.http.post(
      `${this.apiUrl}/exportTLS2B030`,
      body,
      { responseType: 'blob', observe: 'response' }
    ) as Observable<HttpResponse<Blob>>;
  }
}
