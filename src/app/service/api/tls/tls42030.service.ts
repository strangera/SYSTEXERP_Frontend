import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiRequest, ApiResponse } from '@shared/utils/rxjs-operators/validate-api-response';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

/** 查詢條件 */
export interface TLS42030QueryRequest extends ApiRequest {
  menuType?: string[] | null;
  TLT_No?: string[] | null;
  SBM_BegDate?: string | null;
  SBM_EndDate?: string | null;
  SBM_ClsNo?: string[] | null;
}

/** 查詢結果：一列＝一個分類(POS1027C) */
export interface TLS42030Data {
  ID: number;
  MID: number;
  STO_No: string;
  SBM_Type: string;
  TLT_No: string;
  TLT_Name: string | null;
  SBM_BegDate: string;
  SBM_EndDate: string;
  SBM_BtnNo: number;
  SBM_ClsNo: string;
  SBM_ClsName: string;
  ProductCount: number;
}

/** 查詢條件「菜單分類」下拉 */
export interface TLS42030ClsOption {
  SBM_ClsNo: string;
  SBM_ClsName: string;
}

/** 菜單期間下拉(POS1027M) */
export interface TLS42030Menu {
  ID: number;
  MID: number;
  STO_No: string;
  SBM_Type: string;
  TLT_No: string;
  TLT_Name: string | null;
  SBM_BegDate: string;
  SBM_EndDate: string;
}

/** 菜單商品(POS10271) */
export interface TLS42030Product {
  SBM_SeqNo: number;
  SBM_BtnNo: number;
  PLU_MagNo: string | null;
  PLU_No: string | null;
  PLU_Name: string | null;
  PLU_PrnName: string | null;
  PLU_FixPrc: number | null;
  PLU_SalePrc: number | null;
  OtherClasses?: string | null;
}

/** 單筆讀取 */
export interface TLS42030Detail extends TLS42030Data {
  MenuID: number | null;
  Products: TLS42030Product[];
}

export interface TLS42030InsertRequest {
  MenuID: number;
  SBM_ClsNo: string;
  SBM_ClsName: string;
  SBM_BtnNo: number | null;
  SeqNos: number[];
}

export interface TLS42030UpdateRequest {
  ID: number;
  STO_No: string;
  SBM_Type: string;
  TLT_No: string;
  SBM_BegDate: string;
  SBM_ClsNo: string;
  SBM_ClsName: string;
  SBM_BtnNo: number | null;
  SeqNos: number[];
}

@Injectable({ providedIn: 'root' })
export class TLS42030Service {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.ApiUrl + '/TLS0000/TLS4000';

  queryTLS42030(data: TLS42030QueryRequest): Observable<ApiResponse<TLS42030Data[]>> {
    return this.http.post<ApiResponse<TLS42030Data[]>>(`${this.apiUrl}/queryTLS42030`, data);
  }

  queryClsDropDown(tltNo: string[] | null): Observable<ApiResponse<TLS42030ClsOption[]>> {
    return this.http.post<ApiResponse<TLS42030ClsOption[]>>(`${this.apiUrl}/queryTLS42030_ClsDropDown`, { TLT_No: tltNo });
  }

  queryMenuDropDown(sbmType: string, tltNo: string): Observable<ApiResponse<TLS42030Menu[]>> {
    return this.http.post<ApiResponse<TLS42030Menu[]>>(`${this.apiUrl}/queryTLS42030_MenuDropDown`, { SBM_Type: sbmType, TLT_No: tltNo });
  }

  queryProduct(menuId: number, clsNo: string | null): Observable<ApiResponse<TLS42030Product[]>> {
    return this.http.post<ApiResponse<TLS42030Product[]>>(`${this.apiUrl}/queryTLS42030_Product`, { MenuID: menuId, SBM_ClsNo: clsNo });
  }

  getTLS42030(id: number): Observable<ApiResponse<TLS42030Detail>> {
    return this.http.post<ApiResponse<TLS42030Detail>>(`${this.apiUrl}/getTLS42030`, { ID: id });
  }

  insertTLS42030(data: TLS42030InsertRequest): Observable<ApiResponse<number>> {
    return this.http.post<ApiResponse<number>>(`${this.apiUrl}/insertTLS42030`, data);
  }

  updateTLS42030(data: TLS42030UpdateRequest): Observable<ApiResponse<number>> {
    return this.http.post<ApiResponse<number>>(`${this.apiUrl}/updateTLS42030`, data);
  }

  deleteTLS42030(idList: number[]): Observable<ApiResponse<number>> {
    return this.http.post<ApiResponse<number>>(`${this.apiUrl}/deleteTLS42030`, { idList });
  }
}
