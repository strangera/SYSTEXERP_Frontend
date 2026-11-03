-- ============================================================
-- TLS14020 合約模板管理 DB 異動
-- 建立 TLS_TEMPLATE_FILE 表，供 TLS14050 管理模板上傳
-- 以及 TLS14020 列印時從 DB 讀取正確模板
-- ============================================================

-- 1. 建立模板資料表
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'TLS_TEMPLATE_FILE')
BEGIN
    CREATE TABLE TLS_TEMPLATE_FILE (
        id          INT IDENTITY(1,1) PRIMARY KEY,
        store_type  VARCHAR(2)      NOT NULL,   -- '1'=專櫃 '2'=自營 '3'=臨時櫃
        is_renewal  CHAR(1)         NOT NULL,   -- 'N'=新約 'R'=續約
        file_type   CHAR(1)         NOT NULL,   -- 'W'=Word  'P'=PDF
        file_name   NVARCHAR(200)   NOT NULL,
        file_data   VARBINARY(MAX)  NOT NULL,   -- .docx / .pdf 二進位內容
        upd_date    DATETIME        NOT NULL DEFAULT GETDATE(),
        upd_usr     NVARCHAR(50)    NULL,
        CONSTRAINT UQ_TLS_TEMPLATE_FILE UNIQUE (store_type, is_renewal, file_type)
    );
    PRINT 'TLS_TEMPLATE_FILE 建立完成';
END
ELSE
    PRINT 'TLS_TEMPLATE_FILE 已存在，略過建立';
GO

-- ============================================================
-- 2. 初始化資料（將現有模板檔案匯入）
--    ★ 執行前請先用 SSMS 或工具將以下檔案讀成 VARBINARY：
--      ・臨時櫃 Word : {server_root}/template/contract_template.docx  → store_type='3'
--      ・臨時櫃 PDF  : {server_root}/template/management_standards.docx (現為 docx，之後換成 pdf)
--    正式做法：由 TLS14050 管理頁上傳，此處 INSERT 僅供初始化參考
-- ============================================================

-- 以下為 slot 預留列（初始 file_data 請由後端程式從現有檔案讀入後 INSERT）
-- 後端初始化腳本範例（C# 執行一次）：
--   var bytes = File.ReadAllBytes("{templatePath}/contract_template.docx");
--   INSERT INTO TLS_TEMPLATE_FILE (store_type, is_renewal, file_type, file_name, file_data, upd_usr)
--   VALUES ('3','N','W','1-1_臨時櫃租賃契約書20260831完稿.docx', @bytes, 'SYSTEM')
--   ... 同理補其他 5 個 Word + 4 個 PDF 的 slot

-- 確認目前資料
SELECT id, store_type, is_renewal, file_type, file_name, upd_date, upd_usr,
       DATALENGTH(file_data) AS file_size_bytes
FROM TLS_TEMPLATE_FILE
ORDER BY store_type, is_renewal, file_type;
GO

-- ============================================================
-- 3. SP queryTLS14020 補回 tlt_kind 欄位
--    找到現有 SP，在 SELECT 結果加上 t.TLT_Kind AS tlt_kind
--    (此處僅說明，實際修改請在後端 DB 執行)
-- ============================================================
-- 範例（在 SP 的 SELECT 清單加入）：
--   ,t.TLT_Kind    AS tlt_kind
