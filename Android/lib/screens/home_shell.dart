import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../core/api_client.dart';
import '../core/native_bridge.dart';
import '../core/offline_store.dart';
import '../widgets/kairo_motion.dart';

const _kAccent = Color(0xFFFE3605);
const _kOk = Color(0xFF22C55E);
const _kWarn = Color(0xFFF59E0B);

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
    final isDark = widget.themeMode == ThemeMode.dark;
    final border = isDark ? const Color(0xFF2B2B2B) : const Color(0xFFE5E0DC);
    final logo = isDark ? 'assets/darkthemelogo.png' : 'assets/lightthemelogo.png';

    final pages = [
      _HomeDashboardTab(
        summary: _summary,
        focusProfile: _focusProfile,
        syncStatus: _syncStatus,
        sharedBanner: _sharedBanner,
        providersCount: _providers.length,
        onProfileChanged: (p) async {
          await widget.api.request('PATCH', '/auth/me', body: {'focus_profile': p});
          if (mounted) setState(() => _focusProfile = p);
        },
        onSyncPressed: _syncPendingNotes,
        onJumpTab: (idx) => setState(() => _tabIndex = idx),
      ),
      _AiTab(api: widget.api, providers: _providers),
      _NotesTab(
        notes: _notes,
        conflicts: _conflicts,
        sharedBanner: _sharedBanner,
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
        titleSpacing: 16,
        title: Row(
          children: [
            Container(
              width: 30,
              height: 30,
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: border),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(5),
                child: Image.asset(logo, fit: BoxFit.contain),
              ),
            ),
            const SizedBox(width: 10),
            const Text(
              'KairoOS',
              style: TextStyle(fontWeight: FontWeight.w700, fontSize: 18, letterSpacing: -0.4),
            ),
            const SizedBox(width: 10),
            _PillTag(
              label: _focusProfile.toUpperCase(),
              color: _kAccent,
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Toggle theme',
            icon: Icon(
              widget.themeMode == ThemeMode.dark
                  ? Icons.light_mode_outlined
                  : Icons.dark_mode_outlined,
              size: 20,
            ),
            onPressed: () => widget.onThemeChanged(
              widget.themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark,
            ),
          ),
          IconButton(
            tooltip: 'Log out',
            icon: const Icon(Icons.logout, size: 20),
            onPressed: () async {
              try {
                await widget.api.request('POST', '/auth/logout');
              } catch (_) {}
              await widget.api.clearTokens();
              widget.onLoggedOut();
            },
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 260),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        transitionBuilder: (child, anim) => FadeTransition(
          opacity: anim,
          child: SlideTransition(
            position: Tween<Offset>(
              begin: const Offset(0, 0.025),
              end: Offset.zero,
            ).animate(anim),
            child: child,
          ),
        ),
        child: KeyedSubtree(
          key: ValueKey(_tabIndex),
          child: pages[_tabIndex],
        ),
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: border, width: 1)),
        ),
        child: NavigationBar(
          selectedIndex: _tabIndex,
          onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.home_outlined),
              selectedIcon: Icon(Icons.home_rounded),
              label: 'Home',
            ),
            NavigationDestination(
              icon: Icon(Icons.auto_awesome_outlined),
              selectedIcon: Icon(Icons.auto_awesome),
              label: 'AI',
            ),
            NavigationDestination(
              icon: Icon(Icons.description_outlined),
              selectedIcon: Icon(Icons.description),
              label: 'Notes',
            ),
            NavigationDestination(
              icon: Icon(Icons.check_circle_outline),
              selectedIcon: Icon(Icons.check_circle),
              label: 'Tasks',
            ),
            NavigationDestination(
              icon: Icon(Icons.public_outlined),
              selectedIcon: Icon(Icons.public),
              label: 'Browser',
            ),
          ],
        ),
      ),
    );
  }
}

class _PillTag extends StatelessWidget {
  final String label;
  final Color color;
  final bool dot;

  const _PillTag({required this.label, required this.color, this.dot = false});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (dot) ...[
            PulseDot(color: color, size: 6),
            const SizedBox(width: 5),
          ],
          Text(
            label,
            style: GoogleFonts.jetBrainsMono(
              fontSize: 10,
              fontWeight: FontWeight.w600,
              color: color,
              letterSpacing: 0.4,
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;

  const _EmptyState({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.58);
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
        child: Column(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: _kAccent.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, color: _kAccent, size: 24),
            ),
            const SizedBox(height: 12),
            Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            const SizedBox(height: 4),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: muted),
            ),
          ],
        ),
      ),
    );
  }
}

/* ---------- Tab 0: Home Dashboard ---------- */

class _HomeDashboardTab extends StatelessWidget {
  final Map<String, dynamic>? summary;
  final String focusProfile;
  final String syncStatus;
  final String? sharedBanner;
  final int providersCount;
  final Future<void> Function(String) onProfileChanged;
  final VoidCallback onSyncPressed;
  final void Function(int) onJumpTab;

  const _HomeDashboardTab({
    required this.summary,
    required this.focusProfile,
    required this.syncStatus,
    required this.sharedBanner,
    required this.providersCount,
    required this.onProfileChanged,
    required this.onSyncPressed,
    required this.onJumpTab,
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
    final isOffline = syncStatus.toLowerCase().contains('offline');
    final hasConflict = syncStatus.toLowerCase().contains('conflict');
    final statusColor = hasConflict ? _kWarn : (isOffline ? _kWarn : _kOk);
    final muted = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.62);

    return RefreshIndicator(
      color: _kAccent,
      onRefresh: () async => onSyncPressed(),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (sharedBanner != null) ...[
            Card(
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: const BoxDecoration(
                  border: Border(left: BorderSide(color: _kAccent, width: 3)),
                ),
                child: Text(sharedBanner!, style: const TextStyle(fontSize: 13)),
              ),
            ),
            const SizedBox(height: 12),
          ],
          // Editorial Hero Card
          StaggeredReveal(
            index: 0,
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _PillTag(label: syncStatus.toUpperCase(), color: statusColor, dot: true),
                        IconButton(
                          tooltip: 'Sync now',
                          visualDensity: VisualDensity.compact,
                          icon: const Icon(Icons.sync, size: 20),
                          onPressed: onSyncPressed,
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Work. Research.\nCreate. Think.',
                      style: TextStyle(
                        fontSize: 28,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -0.9,
                        height: 1.06,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      providersCount > 0
                          ? '$providersCount AI provider(s) saved in encrypted backend vault.'
                          : 'Configure an AI provider in the Web vault to unlock live completions.',
                      style: TextStyle(fontSize: 13, color: muted),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton.icon(
                            onPressed: () => onJumpTab(1),
                            icon: const Icon(Icons.auto_awesome, size: 17),
                            label: const Text('Ask AI'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () => onJumpTab(2),
                            icon: const Icon(Icons.edit_note, size: 19),
                            label: const Text('Quick Note'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 14),
          // 2x2 Measured Metrics Grid
          StaggeredReveal(
            index: 1,
            child: GridView.count(
              crossAxisCount: 2,
              crossAxisSpacing: 10,
              mainAxisSpacing: 10,
              childAspectRatio: 1.42,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                _MetricCard(
                  label: 'NOTES',
                  countValue: (summary?['notes_count'] as num?)?.toInt() ?? 0,
                  icon: Icons.description_outlined,
                  onTap: () => onJumpTab(2),
                ),
                _MetricCard(
                  label: 'TASKS DONE',
                  countValue: (summary?['tasks_completed'] as num?)?.toInt() ?? 0,
                  suffix: '/${summary?['tasks_total'] ?? 0}',
                  icon: Icons.task_alt_outlined,
                  onTap: () => onJumpTab(3),
                ),
                _MetricCard(
                  label: 'DOCUMENTS',
                  countValue: (summary?['documents_count'] as num?)?.toInt() ?? 0,
                  icon: Icons.menu_book_outlined,
                  onTap: () {},
                ),
                _MetricCard(
                  label: 'AGENT RUNS',
                  countValue: (summary?['agent_executions'] as num?)?.toInt() ?? 0,
                  icon: Icons.smart_toy_outlined,
                  onTap: () {},
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          // Focus Profile Selector
          StaggeredReveal(
            index: 2,
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'FOCUS PROFILE',
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 1.4,
                        color: _kAccent,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Tailor your workspace context',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: profiles
                          .map(
                            (p) => ChoiceChip(
                              label: Text(p),
                              selected: focusProfile == p,
                              selectedColor: _kAccent.withValues(alpha: 0.16),
                              side: BorderSide(
                                color: focusProfile == p
                                    ? _kAccent
                                    : Theme.of(context).dividerTheme.color ?? Colors.grey,
                              ),
                              onSelected: (_) => onProfileChanged(p),
                            ),
                          )
                          .toList(),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          StaggeredReveal(
            index: 3,
            child: Text(
              'All metrics reflect recorded database rows only — zero simulated stats.',
              textAlign: TextAlign.center,
              style: GoogleFonts.jetBrainsMono(fontSize: 10, color: muted),
            ),
          ),
        ],
      ),
    );
  }
}

class _MetricCard extends StatelessWidget {
  final String label;
  final int countValue;
  final String suffix;
  final IconData icon;
  final VoidCallback onTap;

  const _MetricCard({
    required this.label,
    required this.countValue,
    this.suffix = '',
    required this.icon,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.58);
    return PressScale(
      onTap: onTap,
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    label,
                    style: GoogleFonts.jetBrainsMono(
                      fontSize: 10,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 1.0,
                      color: muted,
                    ),
                  ),
                  Icon(icon, size: 17, color: _kAccent),
                ],
              ),
              CountUpNumber(
                value: countValue,
                suffix: suffix,
                style: const TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.8,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/* ---------- Tab 1: AI Command Center ---------- */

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

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _send([String? preset]) async {
    final text = (preset ?? _ctrl.text).trim();
    if (text.isEmpty || _sending) return;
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
    final hasProviders = widget.providers.isNotEmpty;
    final muted = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.6);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
          child: Row(
            children: [
              _PillTag(
                label: hasProviders
                    ? '${widget.providers.length} PROVIDER(S) READY'
                    : 'NO PROVIDER CONFIGURED',
                color: hasProviders ? _kOk : _kWarn,
                dot: true,
              ),
              const Spacer(),
              if (_messages.isNotEmpty)
                TextButton.icon(
                  onPressed: () => setState(() {
                    _messages.clear();
                    _convId = null;
                    _error = null;
                  }),
                  icon: const Icon(Icons.add, size: 16),
                  label: const Text('New Chat', style: TextStyle(fontSize: 12)),
                ),
            ],
          ),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(10),
                child: Row(
                  children: [
                    const Icon(Icons.error_outline, color: Color(0xFFEF4444), size: 18),
                    const SizedBox(width: 8),
                    Expanded(child: Text(_error!, style: const TextStyle(fontSize: 12))),
                  ],
                ),
              ),
            ),
          ),
        Expanded(
          child: _messages.isEmpty
              ? ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    const _EmptyState(
                      icon: Icons.auto_awesome,
                      title: 'AI Command Center',
                      subtitle:
                          'Requests go strictly to your configured provider — zero silent fallback.',
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'QUICK PROMPTS',
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 1.4,
                        color: muted,
                      ),
                    ),
                    const SizedBox(height: 8),
                    for (final prompt in const [
                      'Summarize my priorities for today',
                      'Break down a product launch into milestones',
                      'Draft a structured research outline',
                    ])
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Card(
                          child: ListTile(
                            dense: true,
                            leading: const Icon(Icons.north_east, size: 16, color: _kAccent),
                            title: Text(prompt, style: const TextStyle(fontSize: 13)),
                            onTap: () => _send(prompt),
                          ),
                        ),
                      ),
                  ],
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _messages.length + (_sending ? 1 : 0),
                  itemBuilder: (_, idx) {
                    if (_sending && idx == _messages.length) {
                      return Align(
                        alignment: Alignment.centerLeft,
                        child: Card(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                ThinkingDots(color: _kAccent),
                                const SizedBox(width: 10),
                                Text(
                                  'Thinking',
                                  style: GoogleFonts.jetBrainsMono(fontSize: 11, color: muted),
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }
                    final m = _messages[idx];
                    final isUser = m['role'] == 'user';
                    return Align(
                      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
                      child: Container(
                        constraints: BoxConstraints(
                          maxWidth: MediaQuery.of(context).size.width * 0.84,
                        ),
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(13),
                        decoration: BoxDecoration(
                          color: isUser
                              ? _kAccent.withValues(alpha: 0.16)
                              : Theme.of(context).colorScheme.surface,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: isUser
                                ? _kAccent.withValues(alpha: 0.45)
                                : (Theme.of(context).dividerTheme.color ?? Colors.grey),
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              isUser ? 'YOU' : 'KAIROOS AI',
                              style: GoogleFonts.jetBrainsMono(
                                fontSize: 10,
                                fontWeight: FontWeight.w600,
                                letterSpacing: 1.0,
                                color: isUser ? _kAccent : muted,
                              ),
                            ),
                            const SizedBox(height: 4),
                            SelectableText(
                              m['content'] ?? '',
                              style: const TextStyle(fontSize: 14, height: 1.45),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _ctrl,
                    minLines: 1,
                    maxLines: 3,
                    textInputAction: TextInputAction.send,
                    onSubmitted: (_) => _send(),
                    decoration: const InputDecoration(
                      hintText: 'Ask KairoOS AI...',
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                SizedBox(
                  height: 48,
                  width: 48,
                  child: FilledButton(
                    style: FilledButton.styleFrom(
                      padding: EdgeInsets.zero,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: _sending ? null : _send,
                    child: _sending
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : const Icon(Icons.arrow_upward, size: 20),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/* ---------- Tab 2: Notes Studio ---------- */

class _NotesTab extends StatefulWidget {
  final List<LocalNoteRecord> notes;
  final List<SyncConflict> conflicts;
  final String? sharedBanner;
  final OfflineStore offlineStore;
  final Future<void> Function() onSaved;
  final Future<void> Function() onSync;
  final Future<void> Function(SyncConflict conflict, bool keepLocal) onResolveConflict;

  const _NotesTab({
    required this.notes,
    required this.conflicts,
    required this.sharedBanner,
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

  @override
  void dispose() {
    _titleCtrl.dispose();
    _bodyCtrl.dispose();
    super.dispose();
  }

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
    final muted = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.6);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (widget.sharedBanner != null) ...[
          Card(
            child: Container(
              padding: const EdgeInsets.all(12),
              decoration: const BoxDecoration(
                border: Border(left: BorderSide(color: _kAccent, width: 3)),
              ),
              child: Text(widget.sharedBanner!, style: const TextStyle(fontSize: 13)),
            ),
          ),
          const SizedBox(height: 12),
        ],
        for (final c in widget.conflicts)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Card(
              child: Container(
                padding: const EdgeInsets.all(14),
                decoration: const BoxDecoration(
                  border: Border(left: BorderSide(color: _kWarn, width: 3)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const _PillTag(label: 'SYNC CONFLICT', color: _kWarn, dot: true),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            '${c.serverNote['title']}',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Server rev ${c.serverRevision} vs your base rev ${c.clientBaseRevision}',
                      style: GoogleFonts.jetBrainsMono(fontSize: 11, color: muted),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () => widget.onResolveConflict(c, false),
                            child: const Text('Use Server'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: FilledButton(
                            onPressed: () => widget.onResolveConflict(c, true),
                            child: const Text('Keep Local'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    _PillTag(
                      label: _editing == null ? 'NEW NOTE' : 'EDITING REV ${_editing!.baseRevision}',
                      color: _kAccent,
                    ),
                    if (_editing != null)
                      TextButton(
                        onPressed: () {
                          setState(() => _editing = null);
                          _titleCtrl.clear();
                          _bodyCtrl.clear();
                        },
                        child: const Text('Cancel'),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _titleCtrl,
                  decoration: const InputDecoration(labelText: 'Note title'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _bodyCtrl,
                  maxLines: 4,
                  decoration: const InputDecoration(
                    labelText: 'Markdown content',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: _saveLocalNote,
                  icon: const Icon(Icons.save_outlined, size: 18),
                  label: Text(_editing == null ? 'Save & Sync Note' : 'Update & Sync Note'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'OFFLINE-FIRST NOTES (${widget.notes.length})',
              style: GoogleFonts.jetBrainsMono(
                fontSize: 10,
                fontWeight: FontWeight.w600,
                letterSpacing: 1.4,
                color: muted,
              ),
            ),
            TextButton.icon(
              onPressed: widget.onSync,
              icon: const Icon(Icons.sync, size: 16),
              label: const Text('Sync', style: TextStyle(fontSize: 12)),
            ),
          ],
        ),
        const SizedBox(height: 6),
        if (widget.notes.isEmpty)
          const _EmptyState(
            icon: Icons.description_outlined,
            title: 'No notes yet',
            subtitle: 'Create an offline-first Markdown note above and sync across devices.',
          )
        else
          for (final n in widget.notes)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: ListTile(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  onTap: () => _selectForEdit(n),
                  title: Text(
                    n.title,
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
                  ),
                  subtitle: Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      n.contentMarkdown.isEmpty ? 'Empty note' : n.contentMarkdown,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 13, color: muted),
                    ),
                  ),
                  trailing: _PillTag(
                    label: n.pendingSync ? 'QUEUED' : 'REV ${n.baseRevision}',
                    color: n.pendingSync ? _kWarn : muted,
                  ),
                ),
              ),
            ),
      ],
    );
  }
}

/* ---------- Tab 3: Tasks ---------- */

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

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _addTask() async {
    if (_ctrl.text.trim().isEmpty) return;
    await widget.api.request('POST', '/tasks', body: {'title': _ctrl.text.trim()});
    _ctrl.clear();
    await widget.onChanged();
  }

  Color _priorityColor(String priority) {
    switch (priority.toLowerCase()) {
      case 'urgent':
        return const Color(0xFFEF4444);
      case 'high':
        return _kAccent;
      case 'low':
        return const Color(0xFF6B7280);
      default:
        return _kWarn;
    }
  }

  @override
  Widget build(BuildContext context) {
    final total = widget.tasks.length;
    final done = widget.tasks
        .where((raw) => (raw as Map<String, dynamic>)['status'] == 'done')
        .length;
    final ratio = total == 0 ? 0.0 : done / total;
    final muted = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.6);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        StaggeredReveal(
          index: 0,
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'TASK PROGRESS',
                        style: GoogleFonts.jetBrainsMono(
                          fontSize: 10,
                          fontWeight: FontWeight.w600,
                          letterSpacing: 1.4,
                          color: _kAccent,
                        ),
                      ),
                      Text(
                        '$done / $total DONE',
                        style: GoogleFonts.jetBrainsMono(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: muted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(99),
                    child: TweenAnimationBuilder<double>(
                      tween: Tween<double>(begin: 0, end: ratio),
                      duration: const Duration(milliseconds: 520),
                      curve: Curves.easeOutCubic,
                      builder: (_, value, __) => LinearProgressIndicator(
                        value: value,
                        minHeight: 6,
                        backgroundColor: Theme.of(context).dividerTheme.color,
                        valueColor: const AlwaysStoppedAnimation<Color>(_kAccent),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _ctrl,
                onSubmitted: (_) => _addTask(),
                decoration: const InputDecoration(
                  hintText: 'Add a task...',
                  prefixIcon: Icon(Icons.add_task_outlined, size: 20),
                ),
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              height: 48,
              child: FilledButton(
                onPressed: _addTask,
                child: const Text('Add'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        if (widget.tasks.isEmpty)
          const _EmptyState(
            icon: Icons.check_circle_outline,
            title: 'Clear queue',
            subtitle: 'Add a task above to track progress synced with your Web workspace.',
          )
        else
          for (final raw in widget.tasks)
            Builder(builder: (_) {
              final t = raw as Map<String, dynamic>;
              final isDone = t['status'] == 'done';
              final priority = (t['priority'] as String?) ?? 'medium';
              return Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: CheckboxListTile(
                    activeColor: _kAccent,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    value: isDone,
                    title: Text(
                      t['title'] as String,
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        decoration: isDone ? TextDecoration.lineThrough : null,
                        color: isDone ? muted : null,
                      ),
                    ),
                    subtitle: Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: _PillTag(
                          label: priority.toUpperCase(),
                          color: _priorityColor(priority),
                        ),
                      ),
                    ),
                    onChanged: (checked) async {
                      await widget.api.request(
                        'PATCH',
                        '/tasks/${t['id']}',
                        body: {'status': (checked ?? false) ? 'done' : 'todo'},
                      );
                      await widget.onChanged();
                    },
                  ),
                ),
              );
            }),
      ],
    );
  }
}

/* ---------- Tab 4: Kairo Browser ---------- */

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
  int _progress = 0;
  String _currentUrl = 'https://example.com';

  @override
  void initState() {
    super.initState();
    _webController = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (p) {
            if (mounted) setState(() => _progress = p);
          },
          onPageFinished: (url) {
            if (mounted) {
              setState(() {
                _currentUrl = url;
                _urlCtrl.text = url;
                _progress = 100;
              });
            }
          },
        ),
      )
      ..loadRequest(Uri.parse(_currentUrl));
  }

  @override
  void dispose() {
    _urlCtrl.dispose();
    super.dispose();
  }

  void _navigate(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return;
    final uri = Uri.tryParse(trimmed.startsWith('http') ? trimmed : 'https://$trimmed');
    if (uri != null) _webController.loadRequest(uri);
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
        const SnackBar(content: Text('Saved page reference via Kairo Clip (untrusted web).')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(8),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _urlCtrl,
                          style: GoogleFonts.jetBrainsMono(fontSize: 12),
                          decoration: const InputDecoration(
                            isDense: true,
                            contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                            prefixIcon: Icon(Icons.lock_outline, size: 16),
                            hintText: 'https://...',
                          ),
                          onSubmitted: _navigate,
                        ),
                      ),
                      const SizedBox(width: 6),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        ),
                        onPressed: _clipCurrentPage,
                        icon: const Icon(Icons.bookmark_add_outlined, size: 16),
                        label: const Text('Clip', style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Back',
                        icon: const Icon(Icons.arrow_back, size: 18),
                        onPressed: () async {
                          if (await _webController.canGoBack()) {
                            await _webController.goBack();
                          }
                        },
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Forward',
                        icon: const Icon(Icons.arrow_forward, size: 18),
                        onPressed: () async {
                          if (await _webController.canGoForward()) {
                            await _webController.goForward();
                          }
                        },
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Reload',
                        icon: const Icon(Icons.refresh, size: 18),
                        onPressed: () => _webController.reload(),
                      ),
                      const Spacer(),
                      InkWell(
                        borderRadius: BorderRadius.circular(8),
                        onTap: () => setState(() => _privateMode = !_privateMode),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                          child: _PillTag(
                            label: _privateMode ? 'PRIVATE ON' : 'PRIVATE OFF',
                            color: _privateMode ? _kWarn : const Color(0xFF777777),
                            dot: _privateMode,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
        if (_progress > 0 && _progress < 100)
          LinearProgressIndicator(
            value: _progress / 100.0,
            minHeight: 2,
            valueColor: const AlwaysStoppedAnimation<Color>(_kAccent),
            backgroundColor: Colors.transparent,
          ),
        if (_privateMode)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            color: _kWarn.withValues(alpha: 0.14),
            child: Text(
              'Private session active — captures are blocked from cloud sync.',
              textAlign: TextAlign.center,
              style: GoogleFonts.jetBrainsMono(fontSize: 10, color: _kWarn),
            ),
          ),
        Expanded(child: WebViewWidget(controller: _webController)),
      ],
    );
  }
}
