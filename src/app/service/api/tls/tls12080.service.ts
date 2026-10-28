import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, map, Observable, tap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ErrorHandlerService } from '../../../core/services/error-handler.service';

export interface TLS12080QueryRequest {
  apply_no?: string;
  tlt_no?: string;
  tlt_name?: string;
  ven_uniform?: string;
  ven_uniformList?: string[];
  bus_type?: string;
  org_id?: string;
  apply_type?: string;
  approve_status?: string;
  tlt_bdate_start_from?: string;
  tlt_bdate_end_to?: string;
  PageIndex?: number;
  PageSize?: number;
}

export interface TLS12080DetailRequest {
  apply_no: string;
}

export interface TLS12080IntentMainData {
  apply_no?: string;
  apply_type?: string;
  tlt_no?: string;
  tlt_shortname?: string;
  tlt_name?: string;
  ven_no?: string;
  ven_uniform?: string;
  VEN_Name?: string;
  VEN_Address?: string;
  paper_type?: string;
  org_id?: string;
  bus_type?: string;
  bus_class?: string;
  bus_sclass?: string;
  tlt_bdate?: string;
  tlt_edate?: string;
  tlt_contract_bdate?: string;
  tlt_contract_edate?: string;
  feedback_date?: string;
  due_date?: string;
  contact_Date?: string;
  contact_USR_No?: string;
  contact_USR_Name?: string;
  tlt_kind?: string;
  deco_type?: string;
  tlt_term_type?: string;
  comm_comp_type?: string;
  base_rent?: number;
  deposit?: number;
  rece_yn?: string;
  pos_yn?: string;
  cash_yn?: string;
  comm_yn?: string;
  money_type?: string;
  store_way?: string;
  check_type?: string;
  paytype?: string;
  email?: string;
  invoice_email?: string;
  tlt_remark?: string;
  intention_level?: string;
  [key: string]: any;
}

export interface TLS12080LocationData {
  location_no?: string;
  tlt_building: string;
  tlt_floor: string;
  area_no: string;
  tlt_space?: number;
  draw_x?: string;
  draw_y?: string;
  tlt_bdate?: string | null;
  tlt_edate?: string | null;
}

export interface TLS12080SubmitRequest {
  data: TLS12080IntentMainData;
  locations: TLS12080LocationData[];
  operation: 'insert' | 'update';
}

interface APPROVE_TLS12080Request {
  apply_no: string;
}

interface APPROVE_TLS12080_TO_CONTRACT_Request {
  apply_no: string;
}

interface UNAPPROVE_TLS12080Request {
  apply_no: string;
}

interface VOID_TLS12080Request {
  apply_no: string;
}

// ========== 續約查詢介面 ==========

/** 續約查詢請求 */
export interface RenewalQueryRequest {
  ven_no: string;
}

/** 續約用基本資訊 */
export interface RenewalBasicInfo {
  tlt_no: string;
  tlt_shortname: string;
  tlt_name: string;
  ven_uniform: string;
  ven_no: string;
  VEN_Name: string;
  VEN_Address: string;
  paper_type: string;
  org_id: string;
  bus_type: string;
  bus_class: string;
  bus_sclass: string;
  tlt_term_type: string;
  comm_comp_type: string;
  tlt_kind: string;
  deco_type: string;
  edc_yn: string;
  tlt_ctype_mtotal: string;
  overall_status: string;
  rent_ahead: string;
  rent_period: number;
  base_rent: number;
  deposit: number;
  rece_yn: string;
  pos_yn: string;
  cash_yn: string;
  comm_yn: string;
  money_type: string;
  store_way: string;
  check_type: string;
  paytype: string;
  vip_yn: string;
  credit_card: number;
  total_amt: number;
  total_amt_vendor: number;
  total_amt_unit: string;
  total_amt_vendor_unit: string;
  open_deposit: string;
  open_fees: number;
  construct_deposit: string;
  construct_fees: number;
  expiration_deposit: string;
  expiration_fees: number;
  ticket_remarks: string;
  check_day: number;
  invoice_type: string;
  email: string;
  invoice_email: string;
  CHECK_TITLE: string;
  store_tel: string;
  bank_id: string;
  vendor_acct_name: string;
  vendor_acct_no: string;
  contact_tel: string;
  contact_fax: string;
  contact_addr: string;
  water_flag: string;
  electric_flag: string;
  gas_flag: string;
  cap_saletype1: string;
  cap_saletype2: string;
  cap_saletype3: string;
  cap_saletype4: string;
  cap_saletype5: string;
  tlt_remark: string;
}

/** 續約用位置資訊 */
export interface RenewalLocationInfo {
  location_no: string;
  tlt_building: string;
  tlt_floor: string;
  area_no: string;
  tlt_space: number;
  building_desc: string;
  floor_desc: string;
  area_desc: string;
}

/** 續約查詢回應 */
export interface RenewalQueryResponse {
  source_talent_id: string;
  source_apply_no: string;
  source_contract_subno: number;
  next_contract_subno: number;
  BasicInfo: RenewalBasicInfo;
  Locations: RenewalLocationInfo[];
  FareData: any;
  ChargeData: any;
  CommissionData: any;
}

@Injectable({
  providedIn: 'root',
})
export class TLS12080Service {
  private apiUrl: string = environment.ApiUrl;

  constructor(private http: HttpClient, private errorHandler: ErrorHandlerService) { }

  /** 查詢意向書列表 */
  queryTLS12080(payload: TLS12080QueryRequest): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/TLS0000/TLS1000/queryTLS12080`, payload).pipe(
      tap((res) => console.log('查詢意向書列表結果:', res)),
      map((response: { Status: string; Data: any[]; }) => {
        if (response.Status === '0000' && response.Data && Array.isArray(response.Data)) {
          response.Data = response.Data.map((item: any) => ({
            ...item,
            tlt_term_type: item.tlt_term_type?.trim() || ''
          }));
        }
        return response;
      })
    );
  }

  /** 查詢意向書明細 */
  queryTLS12080Detail(request: TLS12080DetailRequest): Observable<any> {
    return this.http.post(`${this.apiUrl}/TLS0000/TLS1000/queryTLS12080Detail`, request).pipe(
      tap((res) => console.log('查詢意向書明細結果:', res)),
      catchError(this.errorHandler.handleError)
    );
  }

  /** 新增或更新意向書 */
  submitFinalTLS12080(payload: TLS12080SubmitRequest): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/TLS0000/TLS1000/submitFinalTLS12080`, payload).pipe(
      tap((res) => console.log('提交意向書結果:', res)),
      catchError(this.errorHandler.handleError)
    );
  }

  /** 審核至要約書（意向書→要約書） */
  approveTLS12080(request: APPROVE_TLS12080Request) {
    return this.http.post<any>(`${this.apiUrl}/TLS0000/TLS1000/approveTLS12080`, request).pipe(
      tap((res) => console.log('審核至要約書結果:', res)),
    );
  }

  /** 審核至契約書（意向書直接→TLTTALENT，跳過要約書） */
  approveTLS12080ToContract(request: APPROVE_TLS12080_TO_CONTRACT_Request) {
    return this.http.post<any>(`${this.apiUrl}/TLS0000/TLS1000/approveTLS12080ToContract`, request).pipe(
      tap((res) => console.log('審核至契約書結果:', res)),
    );
  }

  /** 反審核 */
  unapproveTLS12080(request: UNAPPROVE_TLS12080Request) {
    return this.http.post<any>(`${this.apiUrl}/TLS0000/TLS1000/unapproveTLS12080`, request).pipe(
      tap((res) => console.log('反審核結果:', res)),
    );
  }

  /** 作廢 */
  voidTLS12080(request: VOID_TLS12080Request) {
    return this.http.post<any>(`${this.apiUrl}/TLS0000/TLS1000/voidTLS12080`, request).pipe(
      tap((res) => console.log('作廢結果:', res)),
    );
  }

  // ========== 續約查詢 ==========

  /**
   * 續約用 - 查詢廠商最新版次契約完整資料
   * @param ven_no 廠商編號
   * @returns 最新版次契約的完整資料（含扣款、抽成、條件）
   */
  queryContractForRenewal(ven_no: string): Observable<RenewalQueryResponse> {
    const payload: RenewalQueryRequest = { ven_no };

    console.log('🔄 查詢續約資料，廠商編號:', ven_no);

    return this.http.post<any>(
      `${this.apiUrl}/TLS0000/TLS1000/queryContractForRenewal`,
      payload
    ).pipe(
      tap((res) => console.log('查詢續約資料結果:', res)),
      map((response) => {
        if (response.Status === '0000') {
          console.log('✅ 續約資料查詢成功:', {
            source_talent_id: response.Data.source_talent_id,
            source_contract_subno: response.Data.source_contract_subno,
            next_contract_subno: response.Data.next_contract_subno
          });
          return response.Data as RenewalQueryResponse;
        }
        const errorMsg = response.Data || response.Message || '查詢續約資料失敗';
        throw { isBusinessError: true, message: errorMsg, status: response.Status };
      }),
      catchError((error) => {
        console.warn('⚠️ 查詢續約資料失敗:', error);

        let errorMessage = '查詢續約資料失敗';
        if (error.isBusinessError) {
          errorMessage = error.message;
        } else if (error?.error?.Data) {
          errorMessage = error.error.Data;
        } else if (error?.error?.Message) {
          errorMessage = error.error.Message;
        } else if (error?.status === 404) {
          errorMessage = '該廠商尚無契約資料';
        }

        return throwError(() => ({ message: errorMessage, originalError: error }));
      })
    );
  }

  /**
   * 刷新使用者資料權限範圍
   */
  refreshUserDataPermissions(): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/User/RefreshUserDataPermissions`, {}).pipe(
      tap((res) => console.log('刷新權限結果:', res)),
      catchError(this.errorHandler.handleError)
    );
  }
}
