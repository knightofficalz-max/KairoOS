import 'package:flutter_test/flutter_test.dart';
import 'package:kairoos/core/offline_store.dart';

void main() {
  test('LocalNoteRecord serializes and deserializes with revision metadata', () {
    final record = LocalNoteRecord(
      localId: 'local_1',
      serverId: 'srv_1',
      title: 'Architecture Notes',
      contentMarkdown: '# KairoOS\nOffline first',
      baseRevision: 3,
      pendingSync: true,
      updatedAt: '2026-12-18T12:00:00Z',
    );

    final roundTrip = LocalNoteRecord.fromMap(record.toMap());
    expect(roundTrip.localId, 'local_1');
    expect(roundTrip.serverId, 'srv_1');
    expect(roundTrip.baseRevision, 3);
    expect(roundTrip.pendingSync, true);
  });
}
