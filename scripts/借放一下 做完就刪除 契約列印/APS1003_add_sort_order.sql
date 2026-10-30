-- APS1003 新增 sort_order 欄位：控制 table2 欄位顯示順序
-- 有設 sort_order 的 print_group 依序排前面；NULL 的排最後（用 cap_name 當標題）
-- 2026-10-29

ALTER TABLE APS1003
ADD sort_order INT NULL;

GO

-- ============================================================
-- 設定 print_group 的顯示順序（同一 print_group 的所有 item 共用同一 sort_order）
-- 可依業務需求調整數字，間距 10 方便日後插入
-- ============================================================
UPDATE APS1003 SET sort_order = 10  WHERE print_group = '母親節';
UPDATE APS1003 SET sort_order = 20  WHERE print_group = '年中慶';
UPDATE APS1003 SET sort_order = 30  WHERE print_group = '週年慶';
UPDATE APS1003 SET sort_order = 40  WHERE print_group = '春節';
UPDATE APS1003 SET sort_order = 50  WHERE print_group = '父親節';
UPDATE APS1003 SET sort_order = 60  WHERE print_group = '樓組加碼';
UPDATE APS1003 SET sort_order = 70  WHERE print_group = '夏出清';
UPDATE APS1003 SET sort_order = 80  WHERE print_group = '行銷贊助';
UPDATE APS1003 SET sort_order = 90  WHERE print_group = '開幕贊助';
UPDATE APS1003 SET sort_order = 100 WHERE print_group = '滿千送百分攤';

-- 沒有 print_group 的項目（D22/D23 等）不設 sort_order → 自動排最後
-- 注意：A24/A37/A38/B23/B24/B28/D06/D16/D17/D20 已另行 UPDATE 為 '滿千送百分攤'（100）

GO

-- 確認結果
SELECT CAP_Item, CAP_Name, print_group, sort_order
FROM APS1003
WHERE TRIM(Print_Area) = 'table2'
ORDER BY sort_order, print_group, CAP_Item;
