-- APS1003 新增欄位：edc_src、print_group
-- 2026-10-29

-- edc_src  CHAR(1) NULL
--   'L' = 甲方提供信用卡作業設備（Landlord）
--   NULL = 不適用
--
-- print_group  NVARCHAR(20) NULL
--   table2 項目的活動群組名稱（母親節/週年慶/年中慶/春節/父親節...）
--   由業務人員在 APS1003 維護，不須改 code

ALTER TABLE APS1003
ADD edc_src    CHAR(1)       NULL,
    print_group NVARCHAR(20) NULL;

GO

-- ============================================================
-- edc_src = 'L'：有勾這些代號 → 甲方提供信用卡設備 → 甲方框填 ■
-- ============================================================
UPDATE APS1003 SET edc_src = 'L' WHERE CAP_Item IN (
    'D01',  -- 中信信用卡手續費-一般
    'D03',  -- 中信信用卡手續費-三期
    'D04',  -- 中信信用卡手續費-六期
    'D07',  -- 中信信用卡手續費-十二期
    'D28',  -- 中信信用卡手續費-二十四期
    'D12',  -- 聯合信用卡手續費-一般
    'D13',  -- 聯合信用卡手續費-三期
    'D14',  -- 聯合信用卡手續費-六期
    'D15'   -- 聯合信用卡手續費-十二期
);

GO

-- ============================================================
-- print_group：table2 項目的活動分組
-- ============================================================
UPDATE APS1003 SET print_area = 'table2', print_group = '母親節'  WHERE CAP_Item IN ('B10','B68','B69','B53');
UPDATE APS1003 SET print_area = 'table2', print_group = '週年慶'  WHERE CAP_Item IN ('B09','B24','B41','B55','B73');
UPDATE APS1003 SET print_area = 'table2', print_group = '年中慶'  WHERE CAP_Item IN ('B11','B28','B54','B70','B71');
UPDATE APS1003 SET print_area = 'table2', print_group = '春節'    WHERE CAP_Item IN ('B08','B57','B23');
UPDATE APS1003 SET print_area = 'table2', print_group = '父親節'  WHERE CAP_Item IN ('B42','B56');
UPDATE APS1003 SET print_area = 'table2', print_group = '樓組加碼' WHERE CAP_Item IN ('B85');
UPDATE APS1003 SET print_area = 'table2', print_group = '夏出清'  WHERE CAP_Item IN ('B86');
UPDATE APS1003 SET print_area = 'table2', print_group = '行銷贊助' WHERE CAP_Item IN ('B38','B67');
UPDATE APS1003 SET print_area = 'table2', print_group = '開幕贊助' WHERE CAP_Item IN ('A01');
UPDATE APS1003 SET print_area = 'table2', print_group = '春節'    WHERE CAP_Item IN ('A37');
UPDATE APS1003 SET print_area = 'table2', print_group = '父親節'  WHERE CAP_Item IN ('A38');
UPDATE APS1003 SET print_area = 'table2', print_group = '滿千送百' WHERE CAP_Item IN ('B23','B24','B28','A37','A38');

GO

-- ============================================================
-- 確認結果
-- ============================================================
SELECT CAP_Item, CAP_Name, Print_Area, print_group, edc_src
FROM APS1003
WHERE edc_src = 'L' OR print_area = 'table2'
ORDER BY Print_Area, print_group, CAP_Item;
