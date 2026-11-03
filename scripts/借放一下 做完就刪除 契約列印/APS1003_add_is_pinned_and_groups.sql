-- APS1003 新增 is_pinned 欄位，並設定 10 個固定群組
-- 2026-11-03
-- float_label IS NOT NULL (含空字串) → table1A（3列含浮動）
-- float_label IS NULL → table1（2列無浮動）
-- is_pinned=1 → 就算合約沒有該費用欄位也固定顯示

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='APS1003' AND COLUMN_NAME='is_pinned')
    ALTER TABLE APS1003 ADD is_pinned BIT NOT NULL DEFAULT 0;
GO

-- ============================================================
-- table1A 固定群組（有 float_label，顯示浮動列）
-- ============================================================

-- Group 1: 行銷贊助費 (sort_order=1)
UPDATE APS1003 SET print_group=N'行銷贊助費', sort_order=1, float_label=N'□', is_pinned=1
WHERE CAP_Item IN ('B07','B50','B61','B67') AND TRIM(Print_Area)='table1';

-- Group 2: 公區管理費 (sort_order=2)
UPDATE APS1003 SET print_group=N'公區管理費', sort_order=2, float_label=N'□', is_pinned=1
WHERE CAP_Item IN ('B01','B30','B49','B60','B65','B77') AND TRIM(Print_Area)='table1';

-- Group 3: 空調冰水費 (sort_order=3)
UPDATE APS1003 SET print_group=N'空調冰水費', sort_order=3, float_label=N'□按表計算', is_pinned=1
WHERE CAP_Item IN ('B21','B31','B51','B62','B66','B79','B80','B81','D10','D29') AND TRIM(Print_Area)='table1';

-- Group 4: 電費 (sort_order=4)
UPDATE APS1003 SET print_group=N'電費', sort_order=4, float_label=N'□按表計算', is_pinned=1
WHERE CAP_Item IN ('B19','B43','B52','B58','B63','B83','D11','D24') AND TRIM(Print_Area)='table1';

-- Group 5: 自來水費 (sort_order=5)
UPDATE APS1003 SET print_group=N'自來水費', sort_order=5, float_label=N'□按表計算', is_pinned=1
WHERE CAP_Item IN ('B18') AND TRIM(Print_Area)='table1';

-- Group 6: 瓦斯費 (sort_order=6)
UPDATE APS1003 SET print_group=N'瓦斯費', sort_order=6, float_label=N'□按表計算', is_pinned=1
WHERE CAP_Item IN ('B20') AND TRIM(Print_Area)='table1';

-- ============================================================
-- table1 固定群組（float_label IS NULL，無浮動列）
-- ============================================================

-- Group 7: POS租金（台）(sort_order=7)
UPDATE APS1003 SET print_group=N'POS租金（台）', sort_order=7, float_label=NULL, is_pinned=1
WHERE CAP_Item IN ('B04','B40','B48','B59') AND TRIM(Print_Area)='table1';

-- Group 8: 公共安全檢查管理費 (sort_order=8)
UPDATE APS1003 SET print_group=N'公共安全檢查管理費', sort_order=8, float_label=NULL, is_pinned=1
WHERE CAP_Item IN ('B32','B34','B39') AND TRIM(Print_Area)='table1';

-- Group 9: 會員卡集點 (sort_order=9)
UPDATE APS1003 SET print_group=N'會員卡集點', sort_order=9, float_label=NULL, is_pinned=1
WHERE CAP_Item IN ('D05','B45','B46') AND TRIM(Print_Area)='table1';

-- Group 10: 取餐呼叫器(20台/組) (sort_order=10)
UPDATE APS1003 SET print_group=N'取餐呼叫器(20台/組)', sort_order=10, float_label=NULL, is_pinned=1
WHERE CAP_Item IN ('B27') AND TRIM(Print_Area)='table1';

GO

-- 確認結果
SELECT CAP_Item, CAP_Type, CAP_Name, print_group, sort_order, float_label, is_pinned, unit
FROM APS1003
WHERE TRIM(Print_Area)='table1' AND print_group IS NOT NULL
ORDER BY sort_order, CAP_Item;
