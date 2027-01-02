CREATE TABLE IF NOT EXISTS owner(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, password TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS folders(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT COLLATE NOCASE NOT NULL,
  parent INTEGER REFERENCES folders(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS siblings ON folders(ifnull(parent,0),title);
CREATE INDEX IF NOT EXISTS children ON folders(parent);
CREATE TABLE IF NOT EXISTS folder_colors(
  folder_id INTEGER PRIMARY KEY REFERENCES folders(id) ON DELETE CASCADE,
  color TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS folder_icons(
  folder_id INTEGER PRIMARY KEY REFERENCES folders(id) ON DELETE CASCADE,
  icon TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tags(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT COLLATE NOCASE NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS bookmarks(id INTEGER PRIMARY KEY AUTOINCREMENT,folder INTEGER REFERENCES folders(id) ON DELETE SET NULL,url TEXT NOT NULL UNIQUE,title TEXT NOT NULL,description TEXT NOT NULL,notes TEXT NOT NULL,image TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS archived(bookmark INTEGER PRIMARY KEY REFERENCES bookmarks(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS bookmark_favicons(bookmark INTEGER PRIMARY KEY REFERENCES bookmarks(id) ON DELETE CASCADE,favicon TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS by_favicon ON bookmark_favicons(favicon);
CREATE INDEX IF NOT EXISTS by_folder ON bookmarks(folder);
CREATE INDEX IF NOT EXISTS by_title ON bookmarks(title COLLATE NOCASE,id);
CREATE INDEX IF NOT EXISTS by_updated ON bookmarks(updated,id);
CREATE INDEX IF NOT EXISTS by_image ON bookmarks(image);
CREATE TABLE IF NOT EXISTS links(bookmark INTEGER REFERENCES bookmarks ON DELETE CASCADE,tag INTEGER REFERENCES tags ON DELETE CASCADE,PRIMARY KEY(bookmark,tag)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS by_tag ON links(tag,bookmark);
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(title,url,description,notes,content='bookmarks',content_rowid='id');
CREATE TRIGGER IF NOT EXISTS added AFTER INSERT ON bookmarks BEGIN
 INSERT INTO search(rowid,title,url,description,notes) VALUES(new.id,new.title,new.url,new.description,new.notes);
END;
CREATE TRIGGER IF NOT EXISTS removed AFTER DELETE ON bookmarks BEGIN
 INSERT INTO search(search,rowid,title,url,description,notes) VALUES('delete',old.id,old.title,old.url,old.description,old.notes);
END;
CREATE TRIGGER IF NOT EXISTS edited AFTER UPDATE OF title,url,description,notes ON bookmarks BEGIN
 INSERT INTO search(search,rowid,title,url,description,notes) VALUES('delete',old.id,old.title,old.url,old.description,old.notes);
 INSERT INTO search(rowid,title,url,description,notes) VALUES(new.id,new.title,new.url,new.description,new.notes);
END;
CREATE TABLE IF NOT EXISTS cache(key TEXT PRIMARY KEY,size INTEGER NOT NULL,used INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS by_use ON cache(used);
CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
