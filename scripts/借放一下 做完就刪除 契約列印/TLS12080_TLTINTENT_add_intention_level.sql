-- TLS12080 意向書 - 新增意願等級欄位
-- 執行前請確認已備份 TLTINTENT 資料表
-- 2026-10-15

ALTER TABLE TLTINTENT
ADD intention_level NCHAR(1) NULL;

GO

-- 欄位說明：
-- intention_level  意願等級
--   ?  未確認
--   A  交涉中(基本條件合意)
--   B  交涉中(反應良好)
--   C  交涉中(反應不好)
--   D  保留
--   F  無意進駐
