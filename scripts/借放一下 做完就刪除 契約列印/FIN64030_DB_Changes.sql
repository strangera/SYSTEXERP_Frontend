-- ============================================================
-- FIN64030 應收票據兌現 — DB 異動彙總腳本
-- 包含：
--   Step 1. GLS1012 加欄位 + 設定初始值
--   Step 2. SP_FIN64030TransVoucher ALTER（完整版）
-- 執行順序：Step1 → Step2
-- ============================================================

-- ==========================
-- Step 1: GLS1012 新增欄位
-- ==========================
IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.GLS1012') AND name = 'AccNoChkBank'
)
    ALTER TABLE dbo.GLS1012 ADD AccNoChkBank varchar(14) NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.GLS1012') AND name = 'AccNoChkAR'
)
    ALTER TABLE dbo.GLS1012 ADD AccNoChkAR varchar(14) NULL;
GO

-- 設定初始值（依各公司實際科目調整）
UPDATE dbo.GLS1012
SET AccNoChkBank = '110302',   -- 票據兌現 D: 銀行存款科目
    AccNoChkAR   = '112101'    -- 票據兌現 C: 應收票據科目
WHERE AccNoChkBank IS NULL OR AccNoChkAR IS NULL;
GO

-- ==========================
-- Step 2: SP_FIN64030TransVoucher
-- 改動點：
--   1. @VoucherType 預設 'CH'（原本 'RC'）
--   2. D/C 科目從 GLS1012 讀取，不再寫死
--   3. #Target 改為 #CHK
--   4. 新增 APS4002 銀行存款明細寫入（僅科目為銀行存款格式時才寫）
--   5. BNK_id 由 ARS4006 JOIN APS1002 取得
-- ==========================
ALTER PROCEDURE [dbo].[SP_FIN64030TransVoucher]
(
      @SysStoreNo          varchar(6)    = '10'
    , @CashDate            date
    , @Ids                 dbo.FIN64020IdTableType READONLY
    , @VoucherType         char(3)       = 'CH'
    , @AccNo_D             varchar(14)   = NULL   -- NULL = 從 GLS1012.AccNoChkBank 讀取
    , @AccNo_C             varchar(14)   = NULL   -- NULL = 從 GLS1012.AccNoChkAR  讀取
    , @ORG_ID              varchar(20)   = '100000'
    , @VouDate             date          = NULL
    , @CRT_USR_No          varchar(16)
    , @CRT_USR_Name        nvarchar(20)
    , @UseNoLock           bit           = 0
    , @VouNo_OUT           varchar(12)   OUTPUT
    , @GLS3001_ID_OUT      bigint        OUTPUT
    , @ProcessedCount_OUT  int           OUTPUT
    , @TotalAmt_OUT        numeric(16,2) OUTPUT
)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        -- 若呼叫端未傳入科目代碼，從 FIN52010 (GLS1012) 讀取
        IF @AccNo_D IS NULL OR @AccNo_C IS NULL
        BEGIN
            SELECT
                @AccNo_D = COALESCE(@AccNo_D, AccNoChkBank),
                @AccNo_C = COALESCE(@AccNo_C, AccNoChkAR)
            FROM dbo.GLS1012
            WHERE CompNo = @SysStoreNo;
        END;
        IF @AccNo_D IS NULL
            THROW 50001, N'請先在 FIN52010 設定票據兌現-銀行存款科目(借方)。', 1;
        IF @AccNo_C IS NULL
            THROW 50001, N'請先在 FIN52010 設定票據兌現-應收票據科目(貸方)。', 1;
        IF @CashDate IS NULL
            THROW 50001, N'兌現日 @CashDate 為必填。', 1;
        IF NOT EXISTS (SELECT 1 FROM @Ids)
            THROW 50001, N'請至少勾選一筆票據。', 1;
        IF ISNULL(@CRT_USR_No, '') = '' OR ISNULL(@CRT_USR_Name, '') = ''
            THROW 50001, N'建立人員與姓名為必填。', 1;

        -- 判斷 AccNoChkBank 是否為銀行存款科目（GLS1005.Voucher_Type='7'），是才寫 APS4002
        DECLARE @IsBankAccNo bit = 0;
        SELECT @IsBankAccNo = 1 FROM dbo.GLS1005 WHERE AccNo = @AccNo_D AND Voucher_Type = '7';

        DECLARE @BatchVouDate date = COALESCE(@VouDate, @CashDate);

        IF OBJECT_ID('tempdb..#CHK') IS NOT NULL DROP TABLE #CHK;
        CREATE TABLE #CHK
        (
            RN        int           NOT NULL,
            ID        bigint        NOT NULL,
            STO_No    varchar(6)    NOT NULL,
            CHK_No    varchar(10)   NOT NULL,
            CHK_Amt   numeric(14,4) NOT NULL,
            VEN_No    varchar(16)   NULL,
            PTA       varchar(19)   NULL,
            RCV_No    varchar(14)   NULL,
            BNK_id    varchar(8)    NULL   -- 從 ARS4006 JOIN APS1002 取得的銀行帳號
        );

        BEGIN TRANSACTION;

        IF (@UseNoLock = 1)
        BEGIN
            INSERT INTO #CHK (RN, ID, STO_No, CHK_No, CHK_Amt, VEN_No, PTA, RCV_No, BNK_id)
            SELECT
                ROW_NUMBER() OVER (ORDER BY A.CHK_No) AS RN,
                A.id, A.STO_No, A.CHK_No, ISNULL(A.CHK_Amt, 0),
                A.VEN_No, A.PTA, A.RCV_No,
                A2.BNK_id
            FROM dbo.ARS4004 A WITH (NOLOCK)
            JOIN @Ids I ON I.ID = A.id
            LEFT JOIN (
                -- ARS4006.BNK_No(3碼)+BNK_BranchNo(3碼) = APS1002.BNK_id(6碼)
                SELECT a6.CHK_No, a6.STO_No, MAX(a2.BNK_id) AS BNK_id
                FROM dbo.ARS4006 a6 WITH (NOLOCK)
                JOIN dbo.APS1002 a2 ON a2.BNK_id = RTRIM(a6.BNK_No) + RTRIM(a6.BNK_BranchNo)
                GROUP BY a6.CHK_No, a6.STO_No
            ) A2 ON A2.CHK_No = A.CHK_No AND A2.STO_No = A.STO_No
            WHERE ISNULL(A.CHK_Amt, 0) > 0;
        END
        ELSE
        BEGIN
            INSERT INTO #CHK (RN, ID, STO_No, CHK_No, CHK_Amt, VEN_No, PTA, RCV_No, BNK_id)
            SELECT
                ROW_NUMBER() OVER (ORDER BY A.CHK_No) AS RN,
                A.id, A.STO_No, A.CHK_No, ISNULL(A.CHK_Amt, 0),
                A.VEN_No, A.PTA, A.RCV_No,
                A2.BNK_id
            FROM dbo.ARS4004 A WITH (UPDLOCK, ROWLOCK)
            JOIN @Ids I ON I.ID = A.id
            LEFT JOIN (
                SELECT a6.CHK_No, a6.STO_No, MAX(a2.BNK_id) AS BNK_id
                FROM dbo.ARS4006 a6 WITH (NOLOCK)
                JOIN dbo.APS1002 a2 ON a2.BNK_id = RTRIM(a6.BNK_No) + RTRIM(a6.BNK_BranchNo)
                GROUP BY a6.CHK_No, a6.STO_No
            ) A2 ON A2.CHK_No = A.CHK_No AND A2.STO_No = A.STO_No
            WHERE ISNULL(A.CHK_Amt, 0) > 0;
        END

        DECLARE @Cnt int, @Tot numeric(16, 2);
        SELECT @Cnt = COUNT(1), @Tot = CONVERT(numeric(16, 2), ISNULL(SUM(CHK_Amt), 0)) FROM #CHK;

        IF (@Cnt = 0)
            THROW 50001, N'票據清單金額皆為 0 或查無資料。', 1;
        IF (SELECT COUNT(DISTINCT RCV_No) FROM #CHK) > 1
            THROW 50001, N'非同一筆帳款單號票據，整批取消', 1;
        IF @Cnt <> (SELECT COUNT(*) FROM @Ids)
            THROW 50001, N'包含不可處理之票據，整批取消。', 1;

        DECLARE @VouNo varchar(12);
        DECLARE @DateNow datetime = GETDATE();
        EXEC dbo.spGetVou_No 0, @DateNow, @VouNo OUTPUT;

        DECLARE @ARS3001NoteDesc nvarchar(100);
        DECLARE @ARS3001PTA      nvarchar(100);
        SELECT TOP (1)
            @ARS3001NoteDesc = b.NoteDesc,
            @ARS3001PTA      = b.PTA
        FROM ars4001 a
        JOIN ars3001 b ON a.ars_no = b.ars_no
        JOIN gls1005 c ON b.accno  = c.accno
        WHERE a.rcv_no = (SELECT TOP (1) RCV_No FROM #CHK);

        -- GLS3001 傳票主檔
        INSERT INTO GLS3001
        (mid, CompNo, VouNo, VouType, VouDate, PostFlag, VoucherType, INV_YN, Remark, CRT_Date, CRT_USR_No, CRT_USR_Name)
        VALUES
        (0, @SysStoreNo, @VouNo, '3', @BatchVouDate, '3', @VoucherType, 'Y',
         (SELECT TOP (1) RCV_No FROM #CHK) + N'應收票據兌現傳票',
         GETDATE(), @CRT_USR_No, @CRT_USR_Name);

        DECLARE @gls3001_id bigint = SCOPE_IDENTITY();

        -- GLS3002 D: 銀行存款（每筆票據各一行）
        INSERT INTO GLS3002
        (mid, gls3001_id, VouNo, CompNo, SerNo, AccDC, AccNo, AccAmt, ORG_ID, DetailNo, PTA, NoteDesc, CRT_Date, CRT_USR_No, CRT_USR_Name)
        SELECT
            0, @gls3001_id, @VouNo, @SysStoreNo,
            RN * 10,
            'D', @AccNo_D, CHK_Amt,
            @ORG_ID, VEN_No, PTA, CHK_No,
            GETDATE(), @CRT_USR_No, @CRT_USR_Name
        FROM #CHK
        ORDER BY CHK_No;

        -- GLS3002 C: 應收票據（加總 1 筆）
        INSERT INTO GLS3002
        (mid, gls3001_id, VouNo, CompNo, SerNo, AccDC, AccNo, AccAmt, DetailNo, NoteDesc, PTA, ORG_ID, CRT_Date, CRT_USR_No, CRT_USR_Name)
        VALUES
        (0, @gls3001_id, @VouNo, @SysStoreNo,
         (@Cnt * 10) + 10,
         'C', @AccNo_C, @Tot,
         (SELECT TOP (1) VEN_No FROM #CHK),
         @ARS3001NoteDesc,
         @ARS3001PTA,
         @ORG_ID,
         GETDATE(), @CRT_USR_No, @CRT_USR_Name);

        -- APS4002 銀行存款明細：僅 AccNoChkBank 為銀行存款格式（Voucher_Type='7'）才寫入
        IF @IsBankAccNo = 1
        BEGIN
            DECLARE @BCPrefix varchar(12) = 'BC' + CONVERT(varchar(8), @CashDate, 112);
            DECLARE @MaxBCSeq int;
            -- 取當天已有的最大流水號，續接
            SELECT @MaxBCSeq = ISNULL(MAX(CAST(RIGHT(TXN_No, 3) AS int)), 0)
            FROM APS4002 WITH (NOLOCK)
            WHERE TXN_No LIKE @BCPrefix + '%';

            INSERT INTO APS4002
            (mid, TXN_No, BNK_id, DAmt, CAmt, VEN_No, Remark, VouNo, Status, Source_No, Source_Date, SYS_ORIGIN, gls3002_id, CRT_Date, CRT_USR_No, CRT_USR_Name)
            SELECT
                0,
                @BCPrefix + RIGHT('000' + CAST(@MaxBCSeq + c.RN AS varchar(10)), 3),
                ISNULL(c.BNK_id, @AccNo_D),   -- 優先用 ARS4006→APS1002 的 BNK_id，找不到退用 AccNoChkBank
                CONVERT(numeric(16, 2), c.CHK_Amt),
                0,
                c.VEN_No,
                c.CHK_No,
                @VouNo,
                '1',
                c.CHK_No,
                @CashDate,
                'AR',
                g.id,
                GETDATE(), @CRT_USR_No, @CRT_USR_Name
            FROM #CHK c
            LEFT JOIN GLS3002 g ON g.gls3001_id = @gls3001_id AND g.SerNo = c.RN * 10 AND g.AccDC = 'D';
        END

        -- 回寫 ARS4004 傳票號碼
        UPDATE A4
           SET A4.VouNo_received = @VouNo
             , A4.UPD_Date       = GETDATE()
             , A4.UPD_USR_No     = @CRT_USR_No
             , A4.UPD_USR_Name   = @CRT_USR_Name
        FROM dbo.ARS4004 A4
        JOIN #CHK t ON t.ID = A4.id;

        COMMIT;

        SET @VouNo_OUT           = @VouNo;
        SET @GLS3001_ID_OUT      = @gls3001_id;
        SET @ProcessedCount_OUT  = @Cnt;
        SET @TotalAmt_OUT        = @Tot;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END
GO
