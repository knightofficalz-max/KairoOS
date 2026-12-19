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
  // 0: Home, 1: Tasks, 2: Notes, 3: AI, 4: Browser (launched from quick bar/menu)
  int _tabIndex = 0;

  Map<String, dynamic>? _summary;
  List<LocalNoteRecord> _notes = [];
  List<dynamic> _tasks = [];
  List<dynamic> _providers = [];
  List<SyncConflict> _conflicts = [];
  String _fullName = 'Workspace';
  String _focusProfile = 'Personal';
  String _syncStatus = 'Synced';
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
        _tabIndex = 2; // Open Notes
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
      final nameVal = (me['full_name'] as String?)?.trim();
      setState(() {
        _summary = analytics['measured'] as Map<String, dynamic>;
        _tasks = tasks;
        _providers = providers;
        _fullName = (nameVal != null && nameVal.isNotEmpty) ? nameVal : 'Workspace';
        _focusProfile = me['focus_profile'] as String? ?? 'Personal';
        _notes = updatedLocal;
        _syncStatus = _conflicts.isEmpty ? 'Synced' : '${_conflicts.length} conflict(s)';
      });
    } catch (_) {
      if (mounted) setState(() => _syncStatus = 'Offline cache');
    }
  }

  Future<void> _syncPendingNotes() async {
    final pending = await _offlineStore.pendingNotes();
    if (pending.isEmpty) {
      await _refreshWorkspace();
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
              : '${parsedConflicts.length} conflict(s)';
        });
      }
      await _refreshWorkspace();
    } catch (_) {
      if (mounted) setState(() => _syncStatus = 'Offline — queued');
    }
  }

  Future<void> _openFocusSelector() async {
    final selected = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (_) => _FocusProfileScreen(
          current: _focusProfile,
          themeMode: widget.themeMode,
        ),
      ),
    );
    if (selected != null && selected != _focusProfile) {
      await widget.api.request('PATCH', '/auth/me', body: {'focus_profile': selected});
      if (mounted) setState(() => _focusProfile = selected);
    }
  }

  void _openQuickCreateSheet() {
    final isDark = widget.themeMode == ThemeMode.dark;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: isDark ? const Color(0xFF181818) : const Color(0xFFFFFFFF),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.grey.withValues(alpha: 0.35),
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              const Text(
                'Quick Action',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -0.5),
              ),
              const SizedBox(height: 12),
              _QuickActionTile(
                icon: Icons.edit_note,
                title: 'New Note',
                subtitle: 'Offline-first Markdown capture',
                onTap: () {
                  Navigator.pop(ctx);
                  setState(() => _tabIndex = 2);
                },
              ),
              _QuickActionTile(
                icon: Icons.add_task,
                title: 'Add Task',
                subtitle: 'Create a tracked workspace task',
                onTap: () {
                  Navigator.pop(ctx);
                  setState(() => _tabIndex = 1);
                },
              ),
              _QuickActionTile(
                icon: Icons.auto_awesome,
                title: 'Ask KairoOS AI',
                subtitle: 'Dispatch to configured provider',
                onTap: () {
                  Navigator.pop(ctx);
                  setState(() => _tabIndex = 3);
                },
              ),
              _QuickActionTile(
                icon: Icons.public,
                title: 'Kairo Browser',
                subtitle: 'Browse & clip untrusted web references',
                onTap: () {
                  Navigator.pop(ctx);
                  setState(() => _tabIndex = 4);
                },
              ),
              _QuickActionTile(
                icon: Icons.tune,
                title: 'Focus Profile ($_focusProfile)',
                subtitle: 'Switch active workflow mode',
                onTap: () {
                  Navigator.pop(ctx);
                  _openFocusSelector();
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _logout() async {
    try {
      await widget.api.request('POST', '/auth/logout');
    } catch (_) {}
    await widget.api.clearTokens();
    widget.onLoggedOut();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = widget.themeMode == ThemeMode.dark;
    final logo = isDark ? 'assets/darkthemelogo.png' : 'assets/lightthemelogo.png';

    final pages = [
      _HomeDashboardTab(
        fullName: _fullName,
        summary: _summary,
        tasks: _tasks,
        notesCount: _notes.length,
        focusProfile: _focusProfile,
        syncStatus: _syncStatus,
        sharedBanner: _sharedBanner,
        themeMode: widget.themeMode,
        onThemeToggle: () => widget.onThemeChanged(isDark ? ThemeMode.light : ThemeMode.dark),
        onSyncPressed: _syncPendingNotes,
        onOpenFocusPicker: _openFocusSelector,
        onToggleTask: (Map<String, dynamic> t) async {
          final next = t['status'] == 'done' ? 'todo' : 'done';
          await widget.api.request('PATCH', '/tasks/${t['id']}', body: {'status': next});
          await _refreshWorkspace();
        },
        onJumpTab: (idx) => setState(() => _tabIndex = idx),
        onLogout: _logout,
      ),
      _TasksTab(api: widget.api, tasks: _tasks, onChanged: _refreshWorkspace),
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
      _AiTab(api: widget.api, providers: _providers, themeMode: widget.themeMode, logoPath: logo),
      _KairoBrowserTab(api: widget.api, onBackHome: () => setState(() => _tabIndex = 0)),
    ];

    return Scaffold(
      backgroundColor: _tabIndex == 0 ? const Color(0xFF101010) : null,
      body: SafeArea(
        bottom: false,
        child: AnimatedSwitcher(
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
      ),
      bottomNavigationBar: _FloatingBlackDock(
        selectedIndex: _tabIndex,
        onSelect: (idx) => setState(() => _tabIndex = idx),
        onPlusTap: _openQuickCreateSheet,
      ),
    );
  }
}

class _FloatingBlackDock extends StatelessWidget {
  final int selectedIndex;
  final void Function(int) onSelect;
  final VoidCallback onPlusTap;

  const _FloatingBlackDock({
    required this.selectedIndex,
    required this.onSelect,
    required this.onPlusTap,
  });

  @override
  Widget build(BuildContext context) {
    final bottomPad = MediaQuery.paddingOf(context).bottom;
    return Container(
      color: const Color(0xFF101010),
      padding: EdgeInsets.fromLTRB(12, 0, 12, bottomPad > 0 ? bottomPad : 8),
      child: SizedBox(
        height: 76,
        child: Stack(
          alignment: Alignment.bottomCenter,
          clipBehavior: Clip.none,
          children: [
            Container(
              height: 62,
              padding: const EdgeInsets.symmetric(horizontal: 10),
              decoration: BoxDecoration(
                color: const Color(0xFF181818),
                borderRadius: BorderRadius.circular(28),
                border: Border.all(color: const Color(0xFF282828)),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: [
                  _DockItem(
                    icon: Icons.home_rounded,
                    label: 'Home',
                    selected: selectedIndex == 0,
                    onTap: () => onSelect(0),
                  ),
                  _DockItem(
                    icon: Icons.check_box_outlined,
                    label: 'Tasks',
                    selected: selectedIndex == 1,
                    onTap: () => onSelect(1),
                  ),
                  const SizedBox(width: 56),
                  _DockItem(
                    icon: Icons.description_outlined,
                    label: 'Notes',
                    selected: selectedIndex == 2,
                    onTap: () => onSelect(2),
                  ),
                  _DockItem(
                    icon: Icons.auto_awesome_outlined,
                    label: 'AI',
                    selected: selectedIndex == 3,
                    onTap: () => onSelect(3),
                  ),
                ],
              ),
            ),
            Positioned(
              top: 0,
              child: PressScale(
                onTap: onPlusTap,
                child: Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    color: _kAccent,
                    shape: BoxShape.circle,
                    boxShadow: [
                      BoxShadow(
                        color: _kAccent.withValues(alpha: 0.45),
                        blurRadius: 16,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: const Icon(Icons.add, color: Colors.white, size: 26),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DockItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _DockItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = selected ? Colors.white : const Color(0xFF888888);
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, color: color, size: 20),
            const SizedBox(height: 2),
            Text(
              label,
              style: TextStyle(
                color: color,
                fontSize: 10.5,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _QuickActionTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _QuickActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      leading: Container(
        width: 40,
        height: 40,
        decoration: BoxDecoration(
          color: _kAccent.withValues(alpha: 0.14),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Icon(icon, color: _kAccent, size: 20),
      ),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
      subtitle: Text(subtitle, style: const TextStyle(fontSize: 12)),
      trailing: const Icon(Icons.chevron_right, size: 18),
      onTap: onTap,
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
        borderRadius: BorderRadius.circular(99),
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

/* ---------- Tab 0: Reference-Faithful Stacked Card Home Dashboard ---------- */

class _HomeDashboardTab extends StatelessWidget {
  final String fullName;
  final Map<String, dynamic>? summary;
  final List<dynamic> tasks;
  final int notesCount;
  final String focusProfile;
  final String syncStatus;
  final String? sharedBanner;
  final ThemeMode themeMode;
  final VoidCallback onThemeToggle;
  final VoidCallback onSyncPressed;
  final VoidCallback onOpenFocusPicker;
  final Future<void> Function(Map<String, dynamic> task) onToggleTask;
  final void Function(int) onJumpTab;
  final VoidCallback onLogout;

  const _HomeDashboardTab({
    required this.fullName,
    required this.summary,
    required this.tasks,
    required this.notesCount,
    required this.focusProfile,
    required this.syncStatus,
    required this.sharedBanner,
    required this.themeMode,
    required this.onThemeToggle,
    required this.onSyncPressed,
    required this.onOpenFocusPicker,
    required this.onToggleTask,
    required this.onJumpTab,
    required this.onLogout,
  });

  static const _months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  String _formatDate(DateTime dt) => '${_months[dt.month - 1]} ${dt.day}, ${dt.year}';

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final tasksCompleted = (summary?['tasks_completed'] as num?)?.toInt() ?? 0;
    final tasksTotal = (summary?['tasks_total'] as num?)?.toInt() ?? 0;
    final tasksPending = (tasksTotal - tasksCompleted).clamp(0, 99999);
    final docsCount = (summary?['documents_count'] as num?)?.toInt() ?? 0;
    final agentRuns = (summary?['agent_executions'] as num?)?.toInt() ?? 0;

    final isDark = themeMode == ThemeMode.dark;
    final cardSurface = isDark ? const Color(0xFF1A1A1A) : const Color(0xFFFFFFFF);
    final stripSurface = isDark ? const Color(0xFF262626) : const Color(0xFFD9D9D9);
    final cardText = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final cardMuted = isDark ? const Color(0xFF9A9A9A) : const Color(0xFF6B6B6B);

    final pendingTasks = tasks.where((t) => (t as Map<String, dynamic>)['status'] != 'done').toList();
    final spotlightTask = pendingTasks.isNotEmpty
        ? pendingTasks.first as Map<String, dynamic>
        : (tasks.isNotEmpty ? tasks.first as Map<String, dynamic> : null);

    // Compute current Mon..Sun week dates
    final monday = now.subtract(Duration(days: now.weekday - 1));
    final weekDays = List.generate(7, (i) => monday.add(Duration(days: i)));
    const weekLetters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

    final initials = fullName
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .take(2)
        .map((p) => p[0].toUpperCase())
        .join();

    return Container(
      color: const Color(0xFF101010),
      child: RefreshIndicator(
        color: _kAccent,
        onRefresh: () async => onSyncPressed(),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 20),
          children: [
            if (sharedBanner != null) ...[
              Container(
                padding: const EdgeInsets.all(14),
                margin: const EdgeInsets.only(bottom: 8),
                decoration: BoxDecoration(
                  color: cardSurface,
                  borderRadius: BorderRadius.circular(22),
                  border: const Border(left: BorderSide(color: _kAccent, width: 4)),
                ),
                child: Text(sharedBanner!, style: TextStyle(fontSize: 13, color: cardText)),
              ),
            ],

            // 1. Welcome Header Card (Ref 3 Screen 1 Top Card)
            StaggeredReveal(
              index: 0,
              child: Container(
                padding: const EdgeInsets.fromLTRB(20, 16, 16, 16),
                decoration: BoxDecoration(
                  color: cardSurface,
                  borderRadius: BorderRadius.circular(28),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Welcome',
                            style: TextStyle(fontSize: 13, color: cardMuted, fontWeight: FontWeight.w500),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            fullName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w500,
                              letterSpacing: -1.0,
                              color: cardText.withValues(alpha: 0.72),
                              height: 1.08,
                            ),
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              GestureDetector(
                                onTap: onOpenFocusPicker,
                                child: _PillTag(label: focusProfile.toUpperCase(), color: _kAccent),
                              ),
                              GestureDetector(
                                onTap: onSyncPressed,
                                child: _PillTag(
                                  label: syncStatus.toUpperCase(),
                                  color: syncStatus.toLowerCase().contains('offline') ? _kWarn : _kOk,
                                  dot: true,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    Column(
                      children: [
                        Container(
                          width: 52,
                          height: 52,
                          decoration: BoxDecoration(
                            color: _kAccent,
                            borderRadius: BorderRadius.circular(18),
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            initials.isEmpty ? 'K' : initials,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 19,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        const SizedBox(height: 4),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
                              tooltip: 'Toggle theme',
                              icon: Icon(
                                isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
                                size: 17,
                                color: cardMuted,
                              ),
                              onPressed: onThemeToggle,
                            ),
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
                              tooltip: 'Log out',
                              icon: Icon(Icons.logout, size: 17, color: cardMuted),
                              onPressed: onLogout,
                            ),
                          ],
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 8),

            // 2. My Tasks Summary Card (Ref 3 Screen 1 Card 2)
            StaggeredReveal(
              index: 1,
              child: PressScale(
                onTap: () => onJumpTab(1),
                child: Container(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 18),
                  decoration: BoxDecoration(
                    color: cardSurface,
                    borderRadius: BorderRadius.circular(28),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            'My Tasks',
                            style: TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w600,
                              letterSpacing: -0.6,
                              color: cardText,
                            ),
                          ),
                          Icon(Icons.chevron_right, size: 22, color: cardText),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        _formatDate(now),
                        style: TextStyle(fontSize: 12, color: cardMuted),
                      ),
                      const SizedBox(height: 16),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      width: 16,
                                      height: 16,
                                      decoration: BoxDecoration(
                                        color: _kAccent,
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                      child: const Icon(Icons.check, size: 12, color: Colors.white),
                                    ),
                                    const SizedBox(width: 8),
                                    Text(
                                      '${tasksCompleted.toString().padLeft(2, '0')} Completed',
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w500,
                                        color: cardText,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  children: [
                                    Icon(Icons.schedule, size: 16, color: cardMuted),
                                    const SizedBox(width: 8),
                                    Text(
                                      '${tasksPending.toString().padLeft(2, '0')} Pending',
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w500,
                                        color: cardMuted,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              CountUpNumber(
                                value: tasksTotal,
                                style: TextStyle(
                                  fontSize: 42,
                                  fontWeight: FontWeight.w500,
                                  letterSpacing: -1.6,
                                  height: 0.95,
                                  color: cardText,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'Total Tasks',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                  color: cardText,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 8),

            // 3. Soft Cool-Grey Active Task Strip (Ref 3 Screen 1 Card 3)
            StaggeredReveal(
              index: 2,
              child: Container(
                padding: const EdgeInsets.fromLTRB(20, 14, 14, 14),
                decoration: BoxDecoration(
                  color: stripSurface,
                  borderRadius: BorderRadius.circular(24),
                ),
                child: spotlightTask == null
                    ? InkWell(
                        onTap: () => onJumpTab(1),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'No active tasks yet',
                                    style: TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w600,
                                      color: cardText,
                                    ),
                                  ),
                                  Text(
                                    'Tap to create your first synced task',
                                    style: TextStyle(fontSize: 11.5, color: cardMuted),
                                  ),
                                ],
                              ),
                            ),
                            Container(
                              width: 36,
                              height: 36,
                              decoration: const BoxDecoration(
                                color: Color(0xFF101010),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(Icons.add, color: Colors.white, size: 18),
                            ),
                          ],
                        ),
                      )
                    : Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  spotlightTask['title'] as String,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w600,
                                    color: cardText,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Priority: ${spotlightTask['priority']} · ${spotlightTask['status']}',
                                  style: TextStyle(fontSize: 11.5, color: cardMuted),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 10),
                          PressScale(
                            onTap: () => onToggleTask(spotlightTask),
                            child: Container(
                              width: 36,
                              height: 36,
                              decoration: BoxDecoration(
                                color: spotlightTask['status'] == 'done'
                                    ? _kAccent
                                    : const Color(0xFF101010),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(Icons.check, color: Colors.white, size: 18),
                            ),
                          ),
                        ],
                      ),
              ),
            ),
            const SizedBox(height: 8),

            // 4. Vivid Signal Orange Month Strip Card (Ref 3 Screen 1 Card 4)
            StaggeredReveal(
              index: 3,
              child: Container(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
                decoration: BoxDecoration(
                  color: _kAccent,
                  borderRadius: BorderRadius.circular(28),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            Text(
                              _months[now.month - 1],
                              style: const TextStyle(
                                fontSize: 28,
                                fontWeight: FontWeight.w500,
                                letterSpacing: -0.9,
                                color: Color(0xFFFFFCFA),
                              ),
                            ),
                            const SizedBox(width: 4),
                            const Icon(Icons.arrow_drop_down, color: Color(0xFFFFFCFA)),
                          ],
                        ),
                        Text(
                          '${now.year}',
                          style: GoogleFonts.jetBrainsMono(
                            fontSize: 12,
                            color: Colors.white.withValues(alpha: 0.78),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: List.generate(7, (i) {
                        final day = weekDays[i];
                        final isToday = day.day == now.day && day.month == now.month;
                        return Column(
                          children: [
                            Text(
                              weekLetters[i],
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: isToday ? FontWeight.w700 : FontWeight.w500,
                                color: Colors.white.withValues(alpha: isToday ? 1.0 : 0.75),
                              ),
                            ),
                            const SizedBox(height: 8),
                            Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: isToday ? const Color(0xFFEBE8E4) : Colors.transparent,
                                border: Border.all(
                                  color: isToday
                                      ? const Color(0xFFEBE8E4)
                                      : Colors.white.withValues(alpha: 0.45),
                                ),
                              ),
                              alignment: Alignment.center,
                              child: Text(
                                '${day.day}',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: isToday ? FontWeight.w700 : FontWeight.w500,
                                  color: isToday
                                      ? const Color(0xFF101010)
                                      : Colors.white.withValues(alpha: 0.9),
                                ),
                              ),
                            ),
                          ],
                        );
                      }),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 8),

            // 5. Projects, Notes & Browser Summary Card (Ref 3 Screen 1 Card 5)
            StaggeredReveal(
              index: 4,
              child: Container(
                padding: const EdgeInsets.fromLTRB(20, 18, 16, 18),
                decoration: BoxDecoration(
                  color: cardSurface,
                  borderRadius: BorderRadius.circular(28),
                ),
                child: Column(
                  children: [
                    InkWell(
                      onTap: () => onJumpTab(2),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Notes & Knowledge',
                                style: TextStyle(
                                  fontSize: 21,
                                  fontWeight: FontWeight.w600,
                                  letterSpacing: -0.6,
                                  color: cardText,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                '$notesCount notes · $docsCount docs · $agentRuns agent runs',
                                style: TextStyle(fontSize: 12, color: cardMuted),
                              ),
                            ],
                          ),
                          Icon(Icons.chevron_right, size: 22, color: cardText),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    Divider(color: cardMuted.withValues(alpha: 0.2), height: 1),
                    const SizedBox(height: 12),
                    InkWell(
                      onTap: () => onJumpTab(4),
                      child: Row(
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: _kAccent.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Icon(Icons.public, size: 18, color: _kAccent),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Kairo Browser & Clip',
                                  style: TextStyle(
                                    fontSize: 14.5,
                                    fontWeight: FontWeight.w600,
                                    color: cardText,
                                  ),
                                ),
                                Text(
                                  'WebView with untrusted capture isolation',
                                  style: TextStyle(fontSize: 11.5, color: cardMuted),
                                ),
                              ],
                            ),
                          ),
                          Icon(Icons.chevron_right, size: 20, color: cardMuted),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/* ---------- Reference Image 3 Screen 2: Focus Profile Selector ---------- */

class _FocusProfileScreen extends StatefulWidget {
  final String current;
  final ThemeMode themeMode;

  const _FocusProfileScreen({required this.current, required this.themeMode});

  @override
  State<_FocusProfileScreen> createState() => _FocusProfileScreenState();
}

class _FocusProfileScreenState extends State<_FocusProfileScreen> {
  late String _selected;

  static const _options = [
    ('Personal', 'Everyday workflows & personal notes'),
    ('Development', 'Code, architecture & task execution'),
    ('Study', 'Lectures, transcripts & flashcards'),
    ('Research', 'Evidence-first citations & papers'),
    ('Company Work', 'Team projects & structured goals'),
    ('Content Creation', 'Drafts, ideas & editorial synthesis'),
  ];

  @override
  void initState() {
    super.initState();
    _selected = widget.current;
  }

  @override
  Widget build(BuildContext context) {
    final isDark = widget.themeMode == ThemeMode.dark;
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFF3F2F0);
    final textPrimary = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final textMuted = isDark ? const Color(0xFF9A9A9A) : const Color(0xFF6B6560);
    final ctaBg = isDark ? const Color(0xFFFFFCFA) : const Color(0xFF101010);
    final ctaFg = isDark ? const Color(0xFF101010) : const Color(0xFFFFFCFA);

    return Scaffold(
      backgroundColor: bg,
      body: Stack(
        children: [
          // Bottom upward #FE3605 aura matching Ref 3 Screen 2
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            height: 280,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.bottomCenter,
                    end: Alignment.topCenter,
                    colors: [
                      _kAccent.withValues(alpha: isDark ? 0.55 : 0.84),
                      _kAccent.withValues(alpha: isDark ? 0.18 : 0.28),
                      bg.withValues(alpha: 0),
                    ],
                    stops: const [0.0, 0.45, 1.0],
                  ),
                ),
              ),
            ),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(24, 10, 24, 24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Align(
                    alignment: Alignment.centerLeft,
                    child: IconButton(
                      icon: Icon(Icons.arrow_back, color: textPrimary),
                      onPressed: () => Navigator.pop(context),
                    ),
                  ),
                  const SizedBox(height: 8),
                  StaggeredReveal(
                    index: 0,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'How do you\nplan to use\nKairoOS?',
                          style: TextStyle(
                            fontSize: 38,
                            fontWeight: FontWeight.w500,
                            letterSpacing: -1.4,
                            height: 1.04,
                            color: textPrimary,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          'Choose your active workspace mode',
                          style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: textPrimary),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  Expanded(
                    child: ListView.separated(
                      itemCount: _options.length,
                      separatorBuilder: (_, __) => Divider(
                        color: textPrimary.withValues(alpha: 0.28),
                        height: 1,
                      ),
                      itemBuilder: (_, idx) {
                        final item = _options[idx];
                        final checked = _selected == item.$1;
                        return InkWell(
                          onTap: () => setState(() => _selected = item.$1),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        item.$1,
                                        style: TextStyle(
                                          fontSize: 24,
                                          fontWeight: FontWeight.w500,
                                          letterSpacing: -0.7,
                                          color: textPrimary,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        item.$2,
                                        style: TextStyle(fontSize: 12, color: textMuted),
                                      ),
                                    ],
                                  ),
                                ),
                                AnimatedContainer(
                                  duration: const Duration(milliseconds: 180),
                                  width: 24,
                                  height: 24,
                                  decoration: BoxDecoration(
                                    color: checked ? _kAccent : Colors.transparent,
                                    borderRadius: BorderRadius.circular(6),
                                    border: Border.all(
                                      color: checked ? _kAccent : textPrimary.withValues(alpha: 0.55),
                                      width: 1.6,
                                    ),
                                  ),
                                  child: checked
                                      ? const Icon(Icons.check, size: 16, color: Colors.white)
                                      : null,
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 16),
                  PressScale(
                    onTap: () => Navigator.pop(context, _selected),
                    child: Container(
                      height: 54,
                      decoration: BoxDecoration(
                        color: ctaBg,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        'Continue',
                        style: TextStyle(
                          color: ctaFg,
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/* ---------- Tab 3: Reference Image 3 Screen 3 AI Orb & Chat ---------- */

class _AiTab extends StatefulWidget {
  final KairoApiClient api;
  final List<dynamic> providers;
  final ThemeMode themeMode;
  final String logoPath;

  const _AiTab({
    required this.api,
    required this.providers,
    required this.themeMode,
    required this.logoPath,
  });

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
    final isDark = widget.themeMode == ThemeMode.dark;
    final bg = isDark ? const Color(0xFF101010) : const Color(0xFFF2F1EF);
    final surface = isDark ? const Color(0xFF1A1A1A) : const Color(0xFFFFFFFF);
    final muted = isDark ? const Color(0xFF9A9A9A) : const Color(0xFF6B6560);
    final hasProviders = widget.providers.isNotEmpty;

    return Container(
      color: bg,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 6),
            child: Row(
              children: [
                SizedBox(
                  width: 30,
                  height: 30,
                  child: Image.asset(widget.logoPath, fit: BoxFit.contain),
                ),
                const Spacer(),
                _PillTag(
                  label: hasProviders
                      ? '${widget.providers.length} PROVIDER(S) READY'
                      : 'NO PROVIDER CONFIGURED',
                  color: hasProviders ? _kOk : _kWarn,
                  dot: true,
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
                ? Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Spacer(),
                      DiffusedAuraOrb(size: 164, thinking: _sending),
                      const SizedBox(height: 20),
                      if (_sending)
                        ThinkingDots(color: _kAccent)
                      else
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          alignment: WrapAlignment.center,
                          children: [
                            for (final prompt in const [
                              'Summarize my priorities',
                              'Plan today milestones',
                              'Draft research outline',
                            ])
                              ActionChip(
                                label: Text(prompt, style: const TextStyle(fontSize: 12)),
                                onPressed: () => _send(prompt),
                              ),
                          ],
                        ),
                      const Spacer(),
                    ],
                  )
                : ListView.builder(
                    padding: const EdgeInsets.all(16),
                    itemCount: _messages.length + (_sending ? 1 : 0),
                    itemBuilder: (_, idx) {
                      if (_sending && idx == _messages.length) {
                        return Align(
                          alignment: Alignment.centerLeft,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                            decoration: BoxDecoration(
                              color: surface,
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: ThinkingDots(color: _kAccent),
                          ),
                        );
                      }
                      final m = _messages[idx];
                      final isUser = m['role'] == 'user';
                      return Align(
                        alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          constraints: BoxConstraints(
                            maxWidth: MediaQuery.sizeOf(context).width * 0.82,
                          ),
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: isUser ? const Color(0xFF101010) : surface,
                            borderRadius: BorderRadius.circular(20),
                            border: isUser && isDark
                                ? Border.all(color: const Color(0xFF2D2D2D))
                                : null,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                isUser ? 'YOU' : 'KAIROOS AI',
                                style: GoogleFonts.jetBrainsMono(
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w600,
                                  letterSpacing: 1.0,
                                  color: isUser ? _kAccent : muted,
                                ),
                              ),
                              const SizedBox(height: 4),
                              SelectableText(
                                m['content'] ?? '',
                                style: TextStyle(
                                  fontSize: 14,
                                  height: 1.45,
                                  color: isUser ? Colors.white : null,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
          // Minimalist Reference Screen 3 Bottom Action Bar (Orange circle + input + X circle)
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 8, 18, 16),
            child: Row(
              children: [
                PressScale(
                  onTap: _sending ? null : _send,
                  child: Container(
                    width: 48,
                    height: 48,
                    decoration: const BoxDecoration(
                      color: _kAccent,
                      shape: BoxShape.circle,
                    ),
                    child: _sending
                        ? const Padding(
                            padding: EdgeInsets.all(14),
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : const Icon(Icons.arrow_upward, color: Colors.white, size: 22),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: _ctrl,
                    textAlign: TextAlign.center,
                    onSubmitted: (_) => _send(),
                    decoration: InputDecoration(
                      hintText: 'Ask KairoOS',
                      filled: true,
                      fillColor: Colors.transparent,
                      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                      border: InputBorder.none,
                      enabledBorder: InputBorder.none,
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(999),
                        borderSide: BorderSide(color: muted.withValues(alpha: 0.3)),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                PressScale(
                  onTap: () => setState(() {
                    _messages.clear();
                    _convId = null;
                    _error = null;
                    _ctrl.clear();
                  }),
                  child: Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: isDark ? const Color(0xFF242424) : const Color(0xFFE4E4E4),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      Icons.close,
                      color: isDark ? Colors.white : const Color(0xFF101010),
                      size: 20,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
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
        StaggeredReveal(
          index: 0,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Notes',
                style: TextStyle(fontSize: 32, fontWeight: FontWeight.w600, letterSpacing: -1.1),
              ),
              TextButton.icon(
                onPressed: widget.onSync,
                icon: const Icon(Icons.sync, size: 16),
                label: const Text('Sync'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        if (widget.sharedBanner != null) ...[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Text(widget.sharedBanner!, style: const TextStyle(fontSize: 13)),
            ),
          ),
          const SizedBox(height: 12),
        ],
        for (final c in widget.conflicts)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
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
        StaggeredReveal(
          index: 1,
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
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
                    decoration: const InputDecoration(hintText: 'Note title'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _bodyCtrl,
                    maxLines: 4,
                    decoration: const InputDecoration(hintText: 'Write Markdown...'),
                  ),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: _saveLocalNote,
                    child: Text(_editing == null ? 'Save & Sync Note' : 'Update & Sync Note'),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 14),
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
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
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

/* ---------- Tab 1: Tasks ---------- */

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
        const StaggeredReveal(
          index: 0,
          child: Text(
            'My Tasks',
            style: TextStyle(fontSize: 32, fontWeight: FontWeight.w600, letterSpacing: -1.1),
          ),
        ),
        const SizedBox(height: 10),
        StaggeredReveal(
          index: 1,
          child: Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: _kAccent,
              borderRadius: BorderRadius.circular(24),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'PROGRESS',
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 1.4,
                        color: Colors.white.withValues(alpha: 0.85),
                      ),
                    ),
                    Text(
                      '$done / $total DONE',
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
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
                      minHeight: 7,
                      backgroundColor: Colors.white.withValues(alpha: 0.28),
                      valueColor: const AlwaysStoppedAnimation<Color>(Colors.white),
                    ),
                  ),
                ),
              ],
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
                decoration: const InputDecoration(hintText: 'Add a new task...'),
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
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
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
  final VoidCallback onBackHome;

  const _KairoBrowserTab({required this.api, required this.onBackHome});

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
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                children: [
                  Row(
                    children: [
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Back to Home',
                        icon: const Icon(Icons.arrow_back, size: 18),
                        onPressed: widget.onBackHome,
                      ),
                      Expanded(
                        child: TextField(
                          controller: _urlCtrl,
                          style: GoogleFonts.jetBrainsMono(fontSize: 12),
                          decoration: const InputDecoration(
                            isDense: true,
                            contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                            hintText: 'https://...',
                          ),
                          onSubmitted: _navigate,
                        ),
                      ),
                      const SizedBox(width: 6),
                      PressScale(
                        onTap: _clipCurrentPage,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: _kAccent,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.bookmark_add_outlined, size: 16, color: Colors.white),
                              SizedBox(width: 4),
                              Text(
                                'Clip',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Web Back',
                        icon: const Icon(Icons.chevron_left, size: 20),
                        onPressed: () async {
                          if (await _webController.canGoBack()) {
                            await _webController.goBack();
                          }
                        },
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        tooltip: 'Web Forward',
                        icon: const Icon(Icons.chevron_right, size: 20),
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
                        borderRadius: BorderRadius.circular(99),
                        onTap: () => setState(() => _privateMode = !_privateMode),
                        child: _PillTag(
                          label: _privateMode ? 'PRIVATE ON' : 'PRIVATE OFF',
                          color: _privateMode ? _kWarn : const Color(0xFF777777),
                          dot: _privateMode,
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
