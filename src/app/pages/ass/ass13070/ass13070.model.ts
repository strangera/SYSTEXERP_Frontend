import { ApiRequest } from '@shared/utils/rxjs-operators/validate-api-response';
/** ASS13070 財產保管單位設定／移轉 - 查詢請求 */
export interface ASS13070QueryRequest extends ApiRequest {
  /** 進貨類型（財產類型 1:資產, 2:列管品） */
  DEPRE_YN?: string | null;
  /** 進貨單號 */
  SUBPOENA_ID?: string | null;
  /** 購入日期(起) */
  GET_DATE_S?: string | null;
  /** 購入日期(迄) */
  GET_DATE_E?: string | null;
  /** 大分類 */
  B_CLASS_ID?: string | null;
  /** 中分類 */
  M_CLASS_ID?: string | null;
  /** 小分類 */
  S_CLASS_ID?: string | null;
  /** 財產編號 */
  ASSET_ID?: string | null;
  /** 保管單位 */
  HOLD_ORG_ID?: string | null;
  /** 保管人 */
  HOLD_EMP_ID?: string | null;
  /** 使用單位 */
  USE_ORG_ID?: string | null;
}

/** queryASS13070 回應 Data 包裝（巢狀 Details） */
export interface ASS13070QueryDataWrapper {
  Details?: ASS13070QueryRow[];
  TotalRows?: number;
  TotalPages?: number;
}

/** 查詢結果列 */
export interface ASS13070QueryRow {
  ID?: number;
  DEPRE_YN?: string | null;
  DEPRE_YN_NAME?: string | null;
  SUBPOENA_ID?: string | null;
  ASSET_ID?: string | null;
  GOODS_ID?: string | null;
  GOODS_NAME?: string | null;
  GET_DATE?: string | Date | null;
  FIR_GET_COST?: number | null;
  ORI_ORG_ID?: string | null;
  ORI_ORG_NAME?: string | null;
  ORI_EMP_ID?: string | null;
  ORI_EMP_NAME?: string | null;
  USE_ORG_ID?: string | null;
  USE_ORG_NAME?: string | null;
  USE_EMP_ID?: string | null;
  USE_EMP_NAME?: string | null;
  RowNum?: number;
}

/** 轉移財產請求 */
export interface ASS13070TransferRequest {
  ID_LIST: number[];
  NEW_HOLD_ORG_ID: string;
  NEW_HOLD_EMP_ID: string;
  NEW_USE_ORG_ID: string;
  /** 新使用人（非必填） */
  NEW_USE_EMP_ID: string | null;
  HANDLE_DATE: string;
}

/** 轉移財產結果查詢請求 */
export interface ASS13070TransferResultRequest {
  ID_LIST: number[];
}

/** transferResultASS13070 單筆列 */
export interface ASS13070TransferResultRow {
  DEPRE_YN?: string | null;
  SUBPOENA_ID?: string | null;
  ASSET_ID?: string | null;
  GOODS_NAME?: string | null;
  INPUT_DATE?: string | null;
  FIR_GET_COST?: number | null;
  ORI_ORG_NAME?: string | null;
  ORI_USER_NAME?: string | null;
  ORI_USE_ORG_NAME?: string | null;
  ORI_USE_USER_NAME?: string | null;
  HOLDER_ORG_NAME?: string | null;
  HOLDER_USER_NAME?: string | null;
  USE_ORG_NAME?: string | null;
  USE_USER_NAME?: string | null;
}

/** 匯出請求（Excel / PDF） */
export interface ASS13070ExportRequest {
  ID_LIST: number[];
}

/** 查詢頁導向新增頁時攜帶的狀態 */
export interface ASS13070CreateNavigationState {
  rows: ASS13070QueryRow[];
}

// ==================== 移轉交接（移植自 ASS13050） ====================

/** queryASS13050 回應 Data 包裝 */
export interface ASS13070HandoverDataWrapper {
  QueryData?: ASS13070HandoverRow[];
  TotalRows?: number;
  TotalPages?: number;
}

/** 移轉交接查詢結果列（對應後端 QueryASS13050ListItem） */
export interface ASS13070HandoverRow {
  /** FAASSET.ID（移轉 ID_LIST 使用） */
  ID?: number;
  ASSET_ID?: string | null;
  /** 財產類型名稱（由 queryASS13070 補入） */
  DEPRE_YN_NAME?: string | null;
  /** 進貨單號（由 queryASS13070 補入） */
  SUBPOENA_ID?: string | null;
  /** 購入日期（由 queryASS13070 補入） */
  GET_DATE?: string | Date | null;
  GOODS_ID?: string | null;
  GOODS_NAME?: string | null;
  QTY?: number | null;
  UNIT?: string | null;
  UNIT_NAME?: string | null;
  /** 原保管單位（= FAASSET 目前 HOLD_ORG_ID） */
  ORI_ORG_ID?: string | null;
  ORI_ORG_NAME?: string | null;
  /** 原保管人（= FAASSET 目前 HOLD_EMP_ID） */
  ORI_EMP_ID?: string | null;
  ORI_EMP_NAME?: string | null;
  /** 原使用單位（= FAASSET 目前 USE_ORG_ID） */
  ORI_USE_ORG_ID?: string | null;
  ORI_USE_ORG_NAME?: string | null;
  /** 原使用人（= FAASSET 目前 USE_EMP_ID） */
  ORI_USE_EMP_ID?: string | null;
  ORI_USE_EMP_NAME?: string | null;
  /** 財產狀態（4:報廢 5:變賣） */
  ASSET_STATUS?: string | null;
  ASSET_STATUS_NAME?: string | null;
  FIR_GET_COST?: number | null;
  NOTES?: string | null;
}

/** 移轉完成後列印用的移轉單明細 */
export interface ASS13070TransferFormRow extends ASS13070HandoverRow {
  NEW_HOLD_ORG_LABEL: string;
  NEW_HOLD_EMP_LABEL: string;
  NEW_USE_ORG_LABEL: string;
  NEW_USE_EMP_LABEL: string;
}

/** 不可移轉的財產狀態：4 報廢、5 變賣 */
export const ASS13070_EXCLUDED_ASSET_STATUS: readonly string[] = ['4', '5'];
