-- ============================================================
-- TLS14050 畫面權限設定（完整三表版）
-- 資料來源：UAT DB 查詢結果（2026-10-30）
-- 適用環境：UAT / 正式（兩邊都要跑，IF NOT EXISTS 保護不會重複）
-- ============================================================

-- ============================================================
-- Step 0：SYS5000 — 快選碼搜尋來源（漏這張表會導致快選碼查無此頁）
--   prog_id = '21450'（TLS14010=21410, TLS14020=21420, 依此類推）
--   prog_up = 'TLS14000'（群組節點）
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM SYS5000 WHERE prog_no = 'TLS14050')
BEGIN
    INSERT INTO SYS5000 (prog_no, prog_id, prog_name, prog_up, module_no, sub_module_no, prog_ispage, prog_stopflag, prog_sort)
    VALUES ('TLS14050', '21450', N'合約模板管理', 'TLS14000', 'TLS', 'TLS10000', 'Y', 'N', 50.1450)
    PRINT 'SYS5000 TLS14050 INSERT 完成'
END
ELSE
    PRINT 'SYS5000 TLS14050 已存在，略過'
GO

-- ============================================================
-- Step 1：tblPrivilege — 選單項目
--   Parent_id = 14（TLS1000 招商暨合約系統群組，同 TLS14020）
--   Code = '2119'，Sort = 19
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM tblPrivilege WHERE Path = 'TLS14050')
BEGIN
    INSERT INTO tblPrivilege
        (Name,                  Code,   Path,       Parent_id, IsPage, IsEnable, Sort, CRT_Date,  CRT_User_id, UPD_Date,  UPD_User_id)
    VALUES
        (N'2119.合約模板管理', '2119', 'TLS14050', 14,        '1',    '1',      19,   GETDATE(), 1,           GETDATE(), 1)
    PRINT 'tblPrivilege TLS14050 INSERT 完成'
END
ELSE
    PRINT 'tblPrivilege TLS14050 已存在，略過'
GO

-- ============================================================
-- Step 2：tblPrivilegeBehavior — 此頁可用功能代碼
--   10=查詢  50=匯入  60=匯出  70=列印  120=上傳
-- ============================================================
DECLARE @behaviors TABLE (fc CHAR(3))
INSERT INTO @behaviors VALUES ('10'),('50'),('60'),('70'),('120')

INSERT INTO tblPrivilegeBehavior (prog_no, function_code, IsEnable, CRT_Date)
SELECT 'TLS14050', fc, 'Y', GETDATE()
FROM @behaviors b
WHERE NOT EXISTS (
    SELECT 1 FROM tblPrivilegeBehavior
    WHERE prog_no = 'TLS14050' AND function_code = b.fc
)
PRINT 'tblPrivilegeBehavior TLS14050 INSERT 完成（已存在的略過）'
GO

-- ============================================================
-- Step 3：tblRoleBehavior — 角色權限
--   role 100001（最高管理員）：10,20,30,40,50,60,70,120
--   role 21130（招商人員）：   10,20,30
-- ============================================================
DECLARE @roleBehaviors TABLE (role_no VARCHAR(10), fc CHAR(3))
INSERT INTO @roleBehaviors VALUES
    ('100001','10'),('100001','20'),('100001','30'),('100001','40'),
    ('100001','50'),('100001','60'),('100001','70'),('100001','120'),
    ('21130', '10'),('21130', '20'),('21130', '30')

INSERT INTO tblRoleBehavior (role_no, prog_no, function_code, IsEnable, CRT_Date, CRT_USR_No, CRT_USR_Name)
SELECT role_no, 'TLS14050', fc, 'Y', GETDATE(), 'SYSTEM', 'SYSTEM'
FROM @roleBehaviors rb
WHERE NOT EXISTS (
    SELECT 1 FROM tblRoleBehavior
    WHERE prog_no = 'TLS14050' AND role_no = rb.role_no AND function_code = rb.fc
)
PRINT 'tblRoleBehavior TLS14050 INSERT 完成（已存在的略過）'
GO

-- ============================================================
-- Step 4：確認三表結果
-- ============================================================
SELECT 'tblPrivilege' AS [Table], ID, Name, Code, Path, Parent_id, IsPage, IsEnable, Sort
FROM tblPrivilege WHERE Path = 'TLS14050';

SELECT 'tblPrivilegeBehavior' AS [Table], prog_no, function_code, IsEnable
FROM tblPrivilegeBehavior WHERE prog_no = 'TLS14050';

SELECT 'tblRoleBehavior' AS [Table], role_no, prog_no, function_code, IsEnable
FROM tblRoleBehavior WHERE prog_no = 'TLS14050'
ORDER BY role_no, function_code;
