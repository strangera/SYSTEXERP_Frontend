CREATE TABLE tblLocationMapPolygon (
  Id          INT           IDENTITY(1,1) PRIMARY KEY,
  LOCATION_No NVARCHAR(20)  NOT NULL,
  building_no NVARCHAR(10)  NOT NULL,
  floor_no    NVARCHAR(10)  NOT NULL,
  map_points  NVARCHAR(MAX) NOT NULL,  -- JSON: [{x:12.3,y:45.6},...]
  updated_at  DATETIME      DEFAULT GETDATE(),
  updated_by  NVARCHAR(20),
  CONSTRAINT UQ_LocationMap UNIQUE (LOCATION_No, building_no, floor_no)
)