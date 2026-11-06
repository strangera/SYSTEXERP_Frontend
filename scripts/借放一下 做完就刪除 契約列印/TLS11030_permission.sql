-- ============================================================
-- TLS11030 專櫃位置圖管理 — 選單設定
-- ============================================================

-- SYS5000: TLS14050 改 prog_id 21130 → 21140
UPDATE SYS5000
SET prog_id = '21140', prog_sort = 50.1140
WHERE prog_no = 'TLS14050';
GO

-- SYS5000: 新增 TLS11030
IF NOT EXISTS (SELECT 1 FROM SYS5000 WHERE prog_no = 'TLS11030')
    INSERT INTO SYS5000 (prog_no, prog_id, prog_name, prog_up, module_no, sub_module_no, prog_ispage, prog_stopflag, prog_sort)
    VALUES ('TLS11030', '21130', N'專櫃位置圖管理', 'TLS11000', 'TLS', 'TLS10000', 'Y', 'N', 50.1130)
GO

-- tblPrivilege: 新增 TLS11030
IF NOT EXISTS (SELECT 1 FROM tblPrivilege WHERE Path = 'TLS11030')
    INSERT INTO tblPrivilege (Name, Code, Path, Parent_id, IsPage, IsEnable, Sort, CRT_Date, CRT_User_id, UPD_Date, UPD_User_id)
    VALUES (N'2120.專櫃位置圖管理', '2120', 'TLS11030', 14, '1', '1', 20, GETDATE(), 1, GETDATE(), 1)
GO

-- tblPrivilegeBehavior: 10查詢 20新增 30修改 120上傳
DECLARE @beh TABLE (fc CHAR(3))
INSERT INTO @beh VALUES ('10'),('20'),('30'),('120')
INSERT INTO tblPrivilegeBehavior (prog_no, function_code, IsEnable, CRT_Date)
SELECT 'TLS11030', fc, 'Y', GETDATE() FROM @beh b
WHERE NOT EXISTS (SELECT 1 FROM tblPrivilegeBehavior WHERE prog_no='TLS11030' AND function_code=b.fc)
GO

-- tblRoleBehavior: 管理員全功能，招商人員 10/20/30
DECLARE @rb TABLE (role_no VARCHAR(10), fc CHAR(3))
INSERT INTO @rb VALUES
    ('100001','10'),('100001','20'),('100001','30'),('100001','120'),
    ('21130', '10'),('21130', '20'),('21130', '30')
INSERT INTO tblRoleBehavior (role_no, prog_no, function_code, IsEnable, CRT_Date, CRT_USR_No, CRT_USR_Name)
SELECT role_no, 'TLS11030', fc, 'Y', GETDATE(), 'SYSTEM', 'SYSTEM' FROM @rb rb
WHERE NOT EXISTS (SELECT 1 FROM tblRoleBehavior WHERE prog_no='TLS11030' AND role_no=rb.role_no AND function_code=rb.fc)
GO

-- 確認結果
SELECT prog_no, prog_id, prog_name, prog_up FROM SYS5000 WHERE prog_no IN ('TLS11030','TLS14050') ORDER BY prog_id;
