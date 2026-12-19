import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

class LocalNoteRecord {
  final String localId;
  final String? serverId;
  final String title;
  final String contentMarkdown;
  final int baseRevision;
  final bool pendingSync;
  final String updatedAt;

  LocalNoteRecord({
    required this.localId,
    this.serverId,
    required this.title,
    required this.contentMarkdown,
    required this.baseRevision,
    required this.pendingSync,
    required this.updatedAt,
  });

  Map<String, dynamic> toMap() => {
        'local_id': localId,
        'server_id': serverId,
        'title': title,
        'content_markdown': contentMarkdown,
        'base_revision': baseRevision,
        'pending_sync': pendingSync ? 1 : 0,
        'updated_at': updatedAt,
      };

  factory LocalNoteRecord.fromMap(Map<String, dynamic> map) => LocalNoteRecord(
        localId: map['local_id'] as String,
        serverId: map['server_id'] as String?,
        title: map['title'] as String,
        contentMarkdown: map['content_markdown'] as String,
        baseRevision: map['base_revision'] as int,
        pendingSync: (map['pending_sync'] as int) == 1,
        updatedAt: map['updated_at'] as String,
      );
}

class SyncConflict {
  final String noteId;
  final int clientBaseRevision;
  final int serverRevision;
  final Map<String, dynamic> serverNote;

  SyncConflict({
    required this.noteId,
    required this.clientBaseRevision,
    required this.serverRevision,
    required this.serverNote,
  });
}

class OfflineStore {
  Database? _db;

  Future<Database> _getDb() async {
    if (_db != null) return _db!;
    final dbDir = await getDatabasesPath();
    final dbPath = p.join(dbDir, 'kairoos_offline.db');
    _db = await openDatabase(
      dbPath,
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE local_notes (
            local_id TEXT PRIMARY KEY,
            server_id TEXT,
            title TEXT NOT NULL,
            content_markdown TEXT NOT NULL,
            base_revision INTEGER NOT NULL,
            pending_sync INTEGER NOT NULL,
            updated_at TEXT NOT NULL
          )
        ''');
      },
    );
    return _db!;
  }

  Future<List<LocalNoteRecord>> listNotes() async {
    final db = await _getDb();
    final rows = await db.query('local_notes', orderBy: 'updated_at DESC');
    return rows.map(LocalNoteRecord.fromMap).toList();
  }

  Future<void> upsertNote(LocalNoteRecord record) async {
    final db = await _getDb();
    await db.insert(
      'local_notes',
      record.toMap(),
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<List<LocalNoteRecord>> pendingNotes() async {
    final db = await _getDb();
    final rows = await db.query('local_notes', where: 'pending_sync = 1');
    return rows.map(LocalNoteRecord.fromMap).toList();
  }

  Future<void> markSynced(String localId, String serverId, int revision) async {
    final db = await _getDb();
    await db.update(
      'local_notes',
      {'server_id': serverId, 'base_revision': revision, 'pending_sync': 0},
      where: 'local_id = ?',
      whereArgs: [localId],
    );
  }
}
