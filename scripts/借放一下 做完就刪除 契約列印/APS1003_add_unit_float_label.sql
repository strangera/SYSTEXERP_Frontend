-- APS1003 新增 unit / float_label 欄位
-- UAT (10.3.21.10) 已執行
-- 正式 (10.3.21.16) 需補跑
-- 2026-11-03

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='APS1003' AND COLUMN_NAME='unit')
    ALTER TABLE APS1003 ADD unit NVARCHAR(10) NULL;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='APS1003' AND COLUMN_NAME='float_label')
    ALTER TABLE APS1003 ADD float_label NVARCHAR(20) NULL;

GO

-- ============================================================
-- unit 批次設定（UAT 已執行，正式需補跑）
-- A類（一次性） → 元/次
-- B類（每月）  → 元/月
-- C類（工程）  → 元/次
-- D類（其他）  → 元/次
-- ============================================================
UPDATE APS1003 SET unit = N'元/次' WHERE TRIM(Print_Area) = 'table1' AND CAP_Type = 'A';
UPDATE APS1003 SET unit = N'元/月' WHERE TRIM(Print_Area) = 'table1' AND CAP_Type = 'B';
UPDATE APS1003 SET unit = N'元/次' WHERE TRIM(Print_Area) = 'table1' AND CAP_Type = 'C';
UPDATE APS1003 SET unit = N'元/次' WHERE TRIM(Print_Area) = 'table1' AND CAP_Type = 'D';

GO

-- 確認結果
SELECT CAP_Item, CAP_Type, CAP_Name, unit, float_label
FROM APS1003
WHERE TRIM(Print_Area) = 'table1'
ORDER BY CAP_Type, CAP_Item;
