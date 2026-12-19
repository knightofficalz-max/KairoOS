import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../core/api_client.dart';
import '../core/native_bridge.dart';
import '../core/offline_store.dart';

class HomeShell extends StatefulWidget {
  final KairoApiClient api;
  final ThemeMode themeMode;
  final Future<void> Function(ThemeMode) onThemeChanged;
  final VoidCallback onLoggedOut;

  const HomeShell({
    super.key,
    required this.api,
    required this.themeMode,
    required this.onThemeChanged,
    required this.onLoggedOut,
  });

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  final OfflineStore _offlineStore = OfflineStore();
  int _tabIndex = 0;

  Map<String, dynamic>? _summary;
  List<LocalNoteRecord> _notes = [];
  List<dynamic> _tasks = [];
  List<dynamic> _providers = [];
  List<SyncConflict> _conflicts = [];
  String _focusProfile = 'Personal';
  String _syncStatus = 'Idle';
  String? _sharedBanner;

  @override
  void initState() {
    super.initState();
    _checkSharedIntent();
    _refreshWorkspace();
  }

  Future<void> _checkSharedIntent() async {
    final intentData = await NativeBridge.consumeInitialIntent();
    if (intentData != null && intentData['text'] != null && mounted) {
      setState(() {
        _sharedBanner = 'Shared to KairoOS: ${intentData['text']}';
        _tabIndex = 2; // Open Notes for quick save
      });
    }
  }

  Future<void> _refreshWorkspace() async {
    final local = await _offlineStore.listNotes();
    final pendingIds = local
        .where((n) => n.pendingSync && n.serverId != null)
        .map((n) => n.serverId!)
        .toSet();
    if (mounted) setState(() => _notes = local);
    try {
      final analytics =
          await widget.api.request('GET', '/analytics/summary') as Map<String, dynamic>;
      final tasks = await widget.api.request('GET', '/tasks') as List<dynamic>;
      final providers = await widget.api.request('GET', '/ai/providers') as List<dynamic>;
      final me = await widget.api.request('GET', '/auth/me') as Map<String, dynamic>;
      final remoteNotes = await widget.api.request('GET', '/notes') as List<dynamic>;

      for (final raw in remoteNotes) {
        final m = raw as Map<String, dynamic>;
        final srvId = m['id'] as String;
        if (pendingIds.contains(srvId)) {
          continue; // Never silently overwrite unsynced offline edits
        }
        await _offlineStore.upsertNote(
          LocalNoteRecord(
            localId: srvId,
            serverId: srvId,
            title: m['title'] as String,
            contentMarkdown: m['content_markdown'] as String,
            baseRevision: m['sync_revision'] as int,
            pendingSync: false,
            updatedAt: m['updated_at'] as String,
          ),
        );
      }
      final updatedLocal = await _offlineStore.listNotes();
      if (!mounted) return;
      setState(() {
        _summary = analytics['measured'] as Map<String, dynamic>;
        _tasks = tasks;
        _providers = providers;
        _focusProfile = me['focus_profile'] as String? ?? 'Personal';
        _notes = updatedLocal;
        _syncStatus = _conflicts.isEmpty ? 'Synced' : '${_conflicts.length} conflict(s)';
      });
    } catch (_) {
      if (mounted) setState(() => _syncStatus = 'Offline (local cache)');
    }
  }

  Future<void> _syncPendingNotes() async {
    final pending = await _offlineStore.pendingNotes();
    if (pending.isEmpty) {
      setState(() => _syncStatus = 'Up to date');
      return;
    }
    try {
      final payload = pending
          .map((n) => {
                if (n.serverId != null) 'id': n.serverId,
                'title': n.title,
                'content_markdown': n.contentMarkdown,
                'base_revision': n.baseRevision,
              })
          .toList();
      final res = await widget.api.request('POST', '/sync/push-notes', body: payload)
          as Map<String, dynamic>;
      final applied = (res['applied'] as List<dynamic>?) ?? [];
      for (final raw in applied) {
        final m = raw as Map<String, dynamic>;
        final srvId = m['id'] as String;
        final rev = m['sync_revision'] as int;
        final match = pending.where((p) => p.serverId == srvId || p.title == m['title']).toList();
        if (match.isNotEmpty) {
          await _offlineStore.markSynced(match.first.localId, srvId, rev);
        }
      }

      final rawConflicts = (res['conflicts'] as List<dynamic>?) ?? [];
      final parsedConflicts = rawConflicts
          .map((c) => SyncConflict(
                noteId: c['note_id'] as String,
                clientBaseRevision: c['client_base_revision'] as int,
                serverRevision: c['server_revision'] as int,
                serverNote: c['server_note'] as Map<String, dynamic>,
              ))
          .toList();
      if (mounted) {
        setState(() {
          _conflicts = parsedConflicts;
          _syncStatus = parsedConflicts.isEmpty
              ? 'Synced'
              : '${parsedConflicts.length} sync conflict(s) detected';
        });
      }
      await _refreshWorkspace();
    } catch (_) {
      if (mounted) setState(() => _syncStatus = 'Offline — queued locally');
    }
  }

  @override
  Widget build(BuildContext context) {
    final logo = widget.themeMode == ThemeMode.light
        ? 'assets/lightthemelogo.png'
        : 'assets/darkthemelogo.png';

    final pages = [
      _HomeDashboardTab(
        summary: _summary,
        focusProfile: _focusProfile,
        syncStatus: _syncStatus,
        sharedBanner: _sharedBanner,
        onProfileChanged: (p) async {
          await widget.api.request('PATCH', '/auth/me', body: {'focus_profile': p});
          if (mounted) setState(() => _focusProfile = p);
        },
        onSyncPressed: _syncPendingNotes,
      ),
      _AiTab(api: widget.api, providers: _providers),
      _NotesTab(
        notes: _notes,
        conflicts: _conflicts,
        offlineStore: _offlineStore,
        onSaved: _refreshWorkspace,
        onSync: _syncPendingNotes,
        onResolveConflict: (SyncConflict c, bool keepLocal) async {
          final target = _notes.firstWhere(
            (n) => n.serverId == c.noteId || n.localId == c.noteId,
          );
          if (keepLocal) {
            await _offlineStore.upsertNote(
              LocalNoteRecord(
                localId: target.localId,
                serverId: c.noteId,
                title: target.title,
                contentMarkdown: target.contentMarkdown,
                baseRevision: c.serverRevision,
                pendingSync: true,
                updatedAt: DateTime.now().toUtc().toIso8601String(),
              ),
            );
          } else {
            await _offlineStore.upsertNote(
              LocalNoteRecord(
                localId: target.localId,
                serverId: c.noteId,
                title: c.serverNote['title'] as String,
                contentMarkdown: c.serverNote['content_markdown'] as String,
                baseRevision: c.serverRevision,
                pendingSync: false,
                updatedAt: c.serverNote['updated_at'] as String,
              ),
            );
          }
          setState(() {
            _conflicts = _conflicts.where((x) => x.noteId != c.noteId).toList();
          });
          await _syncPendingNotes();
        },
      ),
      _TasksTab(api: widget.api, tasks: _tasks, onChanged: _refreshWorkspace),
      _KairoBrowserTab(api: widget.api),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: Image.asset(logo, width: 26, height: 26),
            ),
            const SizedBox(width: 10),
            const Text('KairoOS', style: TextStyle(fontWeight: FontWeight.w700)),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Toggle theme',
            icon: Icon(
              widget.themeMode == ThemeMode.dark ? Icons.light_mode : Icons.dark_mode,
            ),
            onPressed: () => widget.onThemeChanged(
              widget.themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark,
            ),
          ),
          IconButton(
            tooltip: 'Log out',
            icon: const Icon(Icons.logout),
            onPressed: () async {
              try {
                await widget.api.request('POST', '/auth/logout');
              } catch (_) {}
              await widget.api.clearTokens();
              widget.onLoggedOut();
            },
          ),
        ],
      ),
      body: pages[_tabIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.auto_awesome_outlined), label: 'AI'),
          NavigationDestination(icon: Icon(Icons.description_outlined), label: 'Notes'),
          NavigationDestination(icon: Icon(Icons.check_circle_outline), label: 'Tasks'),
          NavigationDestination(icon: Icon(Icons.public_outlined), label: 'Browser'),
        ],
      ),
    );
  }
}

class _HomeDashboardTab extends StatelessWidget {
  final Map<String, dynamic>? summary;
  final String focusProfile;
  final String syncStatus;
  final String? sharedBanner;
  final Future<void> Function(String) onProfileChanged;
  final VoidCallback onSyncPressed;

  const _HomeDashboardTab({
    required this.summary,
    required this.focusProfile,
    required this.syncStatus,
    required this.sharedBanner,
    required this.onProfileChanged,
    required this.onSyncPressed,
  });

  @override
  Widget build(BuildContext context) {
    const profiles = [
      'Study',
      'Development',
      'Company Work',
      'Research',
      'Content Creation',
      'Personal',
    ];

    return RefreshIndicator(
      onRefresh: () async => onSyncPressed(),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (sharedBanner != null)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Text(sharedBanner!),
              ),
            ),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Focus Profile', style: TextStyle(fontWeight: FontWeight.w600)),
                      Chip(label: Text(syncStatus)),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: profiles
                        .map(
                          (p) => ChoiceChip(
                            label: Text(p),
                            selected: focusProfile == p,
                            onSelected: (_) => onProfileChanged(p),
                          ),
                        )
                        .toList(),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Measured Workspace Summary',
                      style: TextStyle(fontWeight: FontWeight.w600)),
                  const SizedBox(height: 8),
                  Text('Notes: ${summary?['notes_count'] ?? 0}'),
                  Text(
                    'Tasks completed: ${summary?['tasks_completed'] ?? 0} / ${summary?['tasks_total'] ?? 0}',
                  ),
                  Text('Documents: ${summary?['documents_count'] ?? 0}'),
                  Text('Agent executions: ${summary?['agent_executions'] ?? 0}'),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AiTab extends StatefulWidget {
  final KairoApiClient api;
  final List<dynamic> providers;

  const _AiTab({required this.api, required this.providers});

  @override
  State<_AiTab> createState() => _AiTabState();
}

class _AiTabState extends State<_AiTab> {
  final _ctrl = TextEditingController();
  final List<Map<String, String>> _messages = [];
  String? _convId;
  bool _sending = false;
  String? _error;

  Future<void> _send() async {
    final text = _ctrl.text.trim();
    if (text.isEmpty) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      if (_convId == null) {
        final conv = await widget.api.request('POST', '/ai/conversations',
            body: {'title': text.substring(0, text.length.clamp(0, 48))}) as Map<String, dynamic>;
        _convId = conv['id'] as String;
      }
      final res = await widget.api.request(
        'POST',
        '/ai/conversations/$_convId/messages',
        body: {'content': text},
      ) as Map<String, dynamic>;
      final assistant = res['assistant_message'] as Map<String, dynamic>;
      setState(() {
        _messages.add({'role': 'user', 'content': text});
        _messages.add({'role': 'assistant', 'content': assistant['content'] as String});
        _ctrl.clear();
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        if (widget.providers.isEmpty)
          const Padding(
            padding: EdgeInsets.all(12),
            child: Text('No AI provider configured. Configure one in Web/Settings first.'),
          ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Text(_error!, style: const TextStyle(color: Color(0xFFEF4444))),
          ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: _messages.length,
            itemBuilder: (_, idx) {
              final m = _messages[idx];
              return Card(
                margin: const EdgeInsets.only(bottom: 10),
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(m['role'] == 'user' ? 'You' : 'KairoOS AI',
                          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12)),
                      const SizedBox(height: 4),
                      Text(m['content'] ?? ''),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _ctrl,
                  decoration: const InputDecoration(
                    hintText: 'Ask KairoOS AI...',
                    border: OutlineInputBorder(),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _sending ? null : _send,
                child: const Icon(Icons.send),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _NotesTab extends StatefulWidget {
  final List<LocalNoteRecord> notes;
  final List<SyncConflict> conflicts;
  final OfflineStore offlineStore;
  final Future<void> Function() onSaved;
  final Future<void> Function() onSync;
  final Future<void> Function(SyncConflict conflict, bool keepLocal) onResolveConflict;

  const _NotesTab({
    required this.notes,
    required this.conflicts,
    required this.offlineStore,
    required this.onSaved,
    required this.onSync,
    required this.onResolveConflict,
  });

  @override
  State<_NotesTab> createState() => _NotesTabState();
}

class _NotesTabState extends State<_NotesTab> {
  final _titleCtrl = TextEditingController();
  final _bodyCtrl = TextEditingController();
  LocalNoteRecord? _editing;

  void _selectForEdit(LocalNoteRecord note) {
    setState(() {
      _editing = note;
      _titleCtrl.text = note.title;
      _bodyCtrl.text = note.contentMarkdown;
    });
  }

  Future<void> _saveLocalNote() async {
    if (_titleCtrl.text.trim().isEmpty) return;
    final editing = _editing;
    final id = editing?.localId ?? 'local_${DateTime.now().millisecondsSinceEpoch}';
    await widget.offlineStore.upsertNote(
      LocalNoteRecord(
        localId: id,
        serverId: editing?.serverId,
        title: _titleCtrl.text.trim(),
        contentMarkdown: _bodyCtrl.text,
        baseRevision: editing?.baseRevision ?? 0,
        pendingSync: true,
        updatedAt: DateTime.now().toUtc().toIso8601String(),
      ),
    );
    setState(() => _editing = null);
    _titleCtrl.clear();
    _bodyCtrl.clear();
    await widget.onSync();
    await widget.onSaved();
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        for (final c in widget.conflicts)
          Card(
            margin: const EdgeInsets.only(bottom: 12),
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Sync conflict: ${c.serverNote['title']}',
                    style: const TextStyle(fontWeight: FontWeight.w700, color: Color(0xFFF59E0B)),
                  ),
                  const SizedBox(height: 6),
                  Text('Server rev ${c.serverRevision} vs your base rev ${c.clientBaseRevision}'),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      OutlinedButton(
                        onPressed: () => widget.onResolveConflict(c, false),
                        child: const Text('Use Server'),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: () => widget.onResolveConflict(c, true),
                        child: const Text('Keep Local'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      _editing == null ? 'Quick Offline-First Note' : 'Editing Note',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    if (_editing != null)
                      TextButton(
                        onPressed: () {
                          setState(() => _editing = null);
                          _titleCtrl.clear();
                          _bodyCtrl.clear();
                        },
                        child: const Text('Cancel Edit'),
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _titleCtrl,
                  decoration: const InputDecoration(labelText: 'Title', border: OutlineInputBorder()),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _bodyCtrl,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Markdown', border: OutlineInputBorder()),
                ),
                const SizedBox(height: 8),
                FilledButton(onPressed: _saveLocalNote, child: const Text('Save & Sync Note')),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        for (final n in widget.notes)
          Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: ListTile(
              onTap: () => _selectForEdit(n),
              title: Text(n.title),
              subtitle: Text(n.contentMarkdown, maxLines: 2, overflow: TextOverflow.ellipsis),
              trailing: Text(n.pendingSync ? 'Queued' : 'rev ${n.baseRevision}'),
            ),
          ),
      ],
    );
  }
}

class _TasksTab extends StatefulWidget {
  final KairoApiClient api;
  final List<dynamic> tasks;
  final Future<void> Function() onChanged;

  const _TasksTab({required this.api, required this.tasks, required this.onChanged});

  @override
  State<_TasksTab> createState() => _TasksTabState();
}

class _TasksTabState extends State<_TasksTab> {
  final _ctrl = TextEditingController();

  Future<void> _addTask() async {
    if (_ctrl.text.trim().isEmpty) return;
    await widget.api.request('POST', '/tasks', body: {'title': _ctrl.text.trim()});
    _ctrl.clear();
    await widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _ctrl,
                decoration: const InputDecoration(hintText: 'New task...', border: OutlineInputBorder()),
              ),
            ),
            const SizedBox(width: 8),
            FilledButton(onPressed: _addTask, child: const Text('Add')),
          ],
        ),
        const SizedBox(height: 12),
        for (final raw in widget.tasks)
          Builder(builder: (_) {
            final t = raw as Map<String, dynamic>;
            final isDone = t['status'] == 'done';
            return Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: CheckboxListTile(
                value: isDone,
                title: Text(t['title'] as String),
                subtitle: Text('Priority: ${t['priority']}'),
                onChanged: (checked) async {
                  await widget.api.request(
                    'PATCH',
                    '/tasks/${t['id']}',
                    body: {'status': (checked ?? false) ? 'done' : 'todo'},
                  );
                  await widget.onChanged();
                },
              ),
            );
          }),
      ],
    );
  }
}

class _KairoBrowserTab extends StatefulWidget {
  final KairoApiClient api;

  const _KairoBrowserTab({required this.api});

  @override
  State<_KairoBrowserTab> createState() => _KairoBrowserTabState();
}

class _KairoBrowserTabState extends State<_KairoBrowserTab> {
  final _urlCtrl = TextEditingController(text: 'https://example.com');
  late final WebViewController _webController;
  bool _privateMode = false;
  String _currentUrl = 'https://example.com';

  @override
  void initState() {
    super.initState();
    _webController = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageFinished: (url) {
            if (mounted) setState(() => _currentUrl = url);
          },
        ),
      )
      ..loadRequest(Uri.parse(_currentUrl));
  }

  Future<void> _clipCurrentPage() async {
    if (_privateMode) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Private mode active: capture to workspace is disabled.')),
      );
      return;
    }
    final titleObj = await _webController.getTitle();
    await widget.api.request('POST', '/browser/captures', body: {
      'title': titleObj ?? _currentUrl,
      'url': _currentUrl,
      'selected_text': 'Captured from Kairo Browser',
    });
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Saved page reference via Kairo Clip')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(8),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _urlCtrl,
                  decoration: const InputDecoration(
                    isDense: true,
                    border: OutlineInputBorder(),
                    hintText: 'https://...',
                  ),
                  onSubmitted: (val) {
                    final uri = Uri.tryParse(val.startsWith('http') ? val : 'https://$val');
                    if (uri != null) _webController.loadRequest(uri);
                  },
                ),
              ),
              IconButton(
                tooltip: _privateMode ? 'Private mode ON' : 'Private mode OFF',
                icon: Icon(_privateMode ? Icons.visibility_off : Icons.visibility),
                onPressed: () => setState(() => _privateMode = !_privateMode),
              ),
              IconButton(
                tooltip: 'Kairo Clip to Workspace',
                icon: const Icon(Icons.bookmark_add_outlined),
                onPressed: _clipCurrentPage,
              ),
            ],
          ),
        ),
        Expanded(child: WebViewWidget(controller: _webController)),
      ],
    );
  }
}
