-- ============================================================
-- TLS14050 畫面權限設定
-- 查詢結果（2026-10-21）：
--   tblPrivilegeBehavior TLS14050  → 已存在 (10,50,60,70,120)
--   tblRoleBehavior role=21130     → 已存在 (10,20,30)
--   tblPrivilege TLS14050          → 缺少，需 INSERT
--
-- 執行環境：UAT DB (Server=10.3.21.10, Database=UATTSRD)
-- ============================================================

-- ============================================================
-- Step 1：tblPrivilege — 新增 TLS14050 功能表項目
--   Parent_id = 14 (TLS1000 招商暨合約系統群組，同 TLS14020)
--   Code = '2119' (TLS14020 為 2118，往後一個)
--   Sort = 19
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM tblPrivilege WHERE Path = 'TLS14050')
BEGIN
    INSERT INTO tblPrivilege
        (Name,              Code,   Path,       Parent_id, IsPage, IsEnable, Sort, CRT_Date,  CRT_User_id, UPD_Date,  UPD_User_id)
    VALUES
        (N'2119.合約模板管理', '2119', 'TLS14050', 14,        '1',    '1',       19,  GETDATE(), 1,           GETDATE(), 1)

    PRINT 'tblPrivilege TLS14050 INSERT 完成'
END
ELSE
    PRINT 'tblPrivilege TLS14050 已存在，略過'

GO

-- ============================================================
-- Step 2：確認所有三個 table 的結果
-- ============================================================
SELECT 'tblPrivilege (TLS14050)' AS [Table],
       ID, Name, Code, Path, Parent_id, IsPage, IsEnable, Sort
FROM tblPrivilege
WHERE Path = 'TLS14050';

SELECT 'tblPrivilegeBehavior (TLS14050)' AS [Table],
       prog_no, function_code, IsEnable
FROM tblPrivilegeBehavior
WHERE prog_no = 'TLS14050';

SELECT 'tblRoleBehavior (TLS14050 role=21130)' AS [Table],
       role_no, prog_no, function_code, IsEnable
FROM tblRoleBehavior
WHERE prog_no = 'TLS14050' AND role_no = '21130';
GO
