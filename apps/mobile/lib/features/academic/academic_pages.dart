import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';

import '../../app/app_controller.dart';

class PageBody extends StatelessWidget {
  const PageBody({super.key, required this.controller, required this.child});
  final AppController controller;
  final Widget child;

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: controller.load,
    child: ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 112),
      children: [
        if (controller.stale)
          const _Banner(
            icon: Icons.cloud_off_outlined,
            text: 'Çevrimdışı önbellek gösteriliyor.',
          ),
        if (controller.errorMessage case final message?)
          _Banner(icon: Icons.error_outline, text: message, error: true),
        if (controller.notice case final message?)
          _Banner(icon: Icons.info_outline, text: message),
        child,
      ],
    ),
  );
}

class _Banner extends StatelessWidget {
  const _Banner({required this.icon, required this.text, this.error = false});
  final IconData icon;
  final String text;
  final bool error;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Card(
      color: error
          ? Theme.of(context).colorScheme.errorContainer
          : Theme.of(context).colorScheme.secondaryContainer,
      child: ListTile(leading: Icon(icon), title: Text(text)),
    ),
  );
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.title, required this.icon});
  final String title;
  final IconData icon;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 48),
    child: Column(
      children: [
        Icon(icon, size: 52),
        const SizedBox(height: 12),
        Text(title, textAlign: TextAlign.center),
      ],
    ),
  );
}

class FocusSessionPage extends StatelessWidget {
  const FocusSessionPage({super.key, required this.controller});
  final AppController controller;

  @override
  Widget build(BuildContext context) {
    final sessions = controller.rows('studySessions');
    final active = sessions
        .where(
          (item) => item['status'] == 'running' || item['status'] == 'paused',
        )
        .firstOrNull;
    return PageBody(
      controller: controller,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Odak sayacı', style: Theme.of(context).textTheme.headlineSmall),
          const Text(
            'Sayaç sunucu başlangıç zamanından geri yüklenir; saniyelik yazma yapılmaz.',
          ),
          const SizedBox(height: 16),
          if (active == null)
            FilledButton.icon(
              onPressed: controller.startFocusSession,
              icon: const Icon(Icons.play_arrow),
              label: const Text('25/5 başlat'),
            )
          else
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    Text(
                      '${active['status']} · ${active['completed_cycles']}/${active['planned_cycles']} döngü',
                    ),
                    Wrap(
                      spacing: 8,
                      children: [
                        FilledButton(
                          onPressed: () => controller.transitionFocusSession(
                            active['id'] as String,
                            active['version'] as int,
                            active['status'] == 'running' ? 'pause' : 'resume',
                          ),
                          child: Text(
                            active['status'] == 'running'
                                ? 'Duraklat'
                                : 'Sürdür',
                          ),
                        ),
                        OutlinedButton(
                          onPressed: () => controller.transitionFocusSession(
                            active['id'] as String,
                            active['version'] as int,
                            'complete',
                          ),
                          child: const Text('Bitir'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 16),
          Text('Geçmiş', style: Theme.of(context).textTheme.titleLarge),
          for (final item in sessions)
            ListTile(
              leading: const Icon(Icons.timer_outlined),
              title: Text(item['method'] as String? ?? 'Oturum'),
              subtitle: Text(
                '${item['status']} · ${((item['total_focus_seconds'] as num? ?? 0) / 60).round()} dk',
              ),
            ),
        ],
      ),
    );
  }
}

class GradeOverviewPage extends StatelessWidget {
  const GradeOverviewPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) => PageBody(
    controller: controller,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Not bileşenleri',
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const Text(
          'Ağırlık, alınan puan ve eksik bileşenler ders bazında gösterilir.',
        ),
        Text(
          'Kredi GNO: ${(controller.data['gpa'] as Map?)?['creditGpa'] ?? '—'} · AKTS GNO: ${(controller.data['gpa'] as Map?)?['ectsGpa'] ?? '—'}',
        ),
        for (final item in controller.rows('gradeComponents'))
          ListTile(
            leading: const Icon(Icons.grade_outlined),
            title: Text(item['name'] as String? ?? 'Bileşen'),
            subtitle: Text(
              '%${item['weight']} · ${item['earned_score'] ?? 'Eksik'}/${item['max_score']}',
            ),
          ),
      ],
    ),
  );
}

class AttendanceOverviewPage extends StatelessWidget {
  const AttendanceOverviewPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) => PageBody(
    controller: controller,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Devam riski', style: Theme.of(context).textTheme.headlineSmall),
        const Text(
          'Güvenli, uyarı, kritik ve limit aşımı sınıfları sunucu hesabıdır.',
        ),
        for (final item in controller.rows('attendanceSummaries'))
          ListTile(
            leading: const Icon(Icons.fact_check_outlined),
            title: Text(
              '%${item['attendance_percent']} · ${item['risk_status']}',
            ),
            subtitle: Text(
              'Kalan devamsızlık hakkı: ${item['remaining_absences']}',
            ),
          ),
      ],
    ),
  );
}

class DocumentsPage extends StatelessWidget {
  const DocumentsPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) => PageBody(
    controller: controller,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Belge kitaplığı',
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const Text('Özel depolama, güvenli işlem durumu ve sayfa bilgileri.'),
        FilledButton.icon(
          onPressed: () async {
            final result = await FilePicker.pickFiles(
              type: FileType.custom,
              allowedExtensions: const [
                'pdf',
                'docx',
                'pptx',
                'txt',
                'png',
                'jpg',
                'jpeg',
              ],
              withData: true,
            );
            final file = result?.files.single;
            if (file?.bytes != null) {
              await controller.uploadDocument(file!.name, file.bytes!);
            }
          },
          icon: const Icon(Icons.upload_file),
          label: const Text('Belge yükle'),
        ),
        for (final item in controller.rows('documents'))
          Card(
            child: ListTile(
              leading: const Icon(Icons.description_outlined),
              title: Text(item['title'] as String? ?? 'Belge'),
              subtitle: Text(
                '${item['status']} · ${item['page_count'] ?? '—'} sayfa',
              ),
              trailing: item['status'] == 'failed'
                  ? IconButton(
                      tooltip: 'Yeniden işle',
                      onPressed: () =>
                          controller.retryDocument(item['id'] as String),
                      icon: const Icon(Icons.replay),
                    )
                  : null,
            ),
          ),
      ],
    ),
  );
}

class RagPage extends StatefulWidget {
  const RagPage({super.key, required this.controller});
  final AppController controller;
  @override
  State<RagPage> createState() => _RagPageState();
}

class _RagPageState extends State<RagPage> {
  final question = TextEditingController();
  final selectedDocuments = <String>{};
  String? selectedCourse;

  @override
  void dispose() {
    question.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final documents = widget.controller.rows('documents');
    final courses = widget.controller.rows('courses');
    final response = widget.controller.ragResponse;
    final citations = (response?['citations'] as List? ?? const [])
        .cast<Map<String, dynamic>>();
    return PageBody(
      controller: widget.controller,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Kaynaklara sor',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const Text(
            'Yanıtlar yalnızca seçili belge parçalarına dayanır ve sayfa kaynağı gösterir.',
          ),
          DropdownButtonFormField<String?>(
            initialValue: selectedCourse,
            decoration: const InputDecoration(labelText: 'Ders filtresi'),
            items: [
              const DropdownMenuItem<String?>(
                value: null,
                child: Text('Tüm dersler'),
              ),
              for (final course in courses)
                DropdownMenuItem<String?>(
                  value: course['id'] as String,
                  child: Text('${course['code']} · ${course['name']}'),
                ),
            ],
            onChanged: (value) => setState(() => selectedCourse = value),
          ),
          const SizedBox(height: 12),
          Text('Belgeler', style: Theme.of(context).textTheme.titleMedium),
          if (documents.isEmpty) const Text('Sorgulanabilir belge bulunmuyor.'),
          for (final document in documents)
            CheckboxListTile(
              value: selectedDocuments.contains(document['id']),
              title: Text(document['title'] as String? ?? 'Belge'),
              subtitle: Text('${document['page_count'] ?? '—'} sayfa'),
              onChanged: document['status'] == 'ready'
                  ? (checked) => setState(() {
                      final id = document['id'] as String;
                      checked == true
                          ? selectedDocuments.add(id)
                          : selectedDocuments.remove(id);
                    })
                  : null,
            ),
          TextField(
            controller: question,
            minLines: 3,
            maxLines: 6,
            maxLength: 2000,
            decoration: const InputDecoration(labelText: 'Sorunuz'),
          ),
          FilledButton.icon(
            onPressed: selectedDocuments.isEmpty
                ? null
                : () => widget.controller.askSources(
                    question: question.text,
                    documentIds: selectedDocuments.toList(),
                    courseId: selectedCourse,
                  ),
            icon: const Icon(Icons.search),
            label: const Text('Kaynaklarda ara'),
          ),
          if (response != null) ...[
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      response['answerStatus'] == 'insufficient_sources'
                          ? 'Kaynaklarda bulunamadı'
                          : 'Yanıt',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    Text(response['answer'] as String? ?? ''),
                    for (final citation in citations)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(Icons.menu_book_outlined),
                        title: Text(
                          '${citation['documentTitle']} · Sayfa ${citation['pageNumber']}',
                        ),
                        subtitle: Text(citation['excerpt'] as String? ?? ''),
                        onTap: () => widget.controller.navigate(
                          AppSection.documents,
                          entityId: citation['documentId'] as String?,
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 16),
          Text(
            'Geçmiş konuşmalar',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          for (final conversation in widget.controller.rows('ragConversations'))
            ListTile(
              leading: const Icon(Icons.forum_outlined),
              title: Text(conversation['title'] as String? ?? 'Konuşma'),
              subtitle: Text(conversation['updated_at'] as String? ?? ''),
            ),
        ],
      ),
    );
  }
}

class AnalyticsPage extends StatelessWidget {
  const AnalyticsPage({super.key, required this.controller});
  final AppController controller;

  static const _metricLabels = {
    'actual_study_minutes': 'Gerçekleşen çalışma',
    'planned_study_minutes': 'Planlanan çalışma',
    'assignment_completion_rate': 'Ödev tamamlama',
    'quiz_accuracy': 'Quiz doğruluğu',
    'flashcard_retention_rate': 'Kart kalıcılığı',
    'average_focus_score': 'Odak puanı',
  };

  String _value(dynamic raw) {
    final metric = (raw as Map? ?? const {}).cast<String, dynamic>();
    final value = metric['value'] ?? 0;
    return switch (metric['unit']) {
      'minutes' => '$value dk',
      'percent' => '%$value',
      'score' => '$value/5',
      _ => '$value',
    };
  }

  @override
  Widget build(BuildContext context) {
    final snapshot = (controller.data['analyticsSnapshot'] as Map? ?? const {})
        .cast<String, dynamic>();
    final metrics = (snapshot['metrics'] as Map? ?? const {})
        .cast<String, dynamic>();
    final courseMetrics = (snapshot['courseMetrics'] as List? ?? const [])
        .cast<Map<String, dynamic>>()
        .where((item) => item['metricKey'] == 'course_study_minutes')
        .toList();
    final courses = {
      for (final course in controller.rows('courses'))
        course['id'] as String: course,
    };
    final reports = controller.rows('weeklyReports');
    final goals = controller.rows('academicGoals');
    return PageBody(
      controller: controller,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Haftalık özet',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          Text(
            '${snapshot['periodStart'] ?? '—'} – ${snapshot['periodEnd'] ?? '—'} · ${snapshot['timezone'] ?? '—'}',
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: _metricLabels.entries
                .map(
                  (entry) => SizedBox(
                    width: 170,
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(entry.value),
                            const SizedBox(height: 4),
                            Text(
                              _value(metrics[entry.key]),
                              style: Theme.of(context).textTheme.headlineSmall,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                )
                .toList(),
          ),
          const SizedBox(height: 16),
          Text(
            'Ders bazlı çalışma süreleri',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          if (courseMetrics.isEmpty)
            const EmptyState(
              title: 'Bu hafta ders bazlı çalışma verisi yok.',
              icon: Icons.bar_chart_outlined,
            )
          else
            ...courseMetrics.map((metric) {
              final course = courses[metric['courseId']];
              final value = (metric['value'] as num?)?.toDouble() ?? 0;
              return Semantics(
                label: '${course?['name'] ?? 'Ders'} $value dakika',
                child: ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(course?['name'] as String? ?? 'Ders'),
                  subtitle: LinearProgressIndicator(
                    value: (value / 600).clamp(0, 1),
                  ),
                  trailing: Text('${value.toStringAsFixed(0)} dk'),
                ),
              );
            }),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: Text(
                  'Hedefler',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ),
              FilledButton.icon(
                onPressed: controller.generateWeeklyReport,
                icon: const Icon(Icons.auto_graph_outlined),
                label: const Text('Rapor oluştur'),
              ),
            ],
          ),
          if (goals.isEmpty)
            const Text('Etkin hedef bulunmuyor.')
          else
            ...goals.map(
              (goal) => ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.flag_outlined),
                title: Text('${goal['goal_type']}'),
                subtitle: Text('Durum: ${goal['status']}'),
                trailing: Text('${goal['target_value']}'),
              ),
            ),
          const SizedBox(height: 16),
          Text(
            'Rapor geçmişi ve detay',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          if (reports.isEmpty)
            const Text('Henüz haftalık rapor oluşturulmadı.')
          else
            ...reports.map(
              (report) => Card(
                child: ListTile(
                  leading: const Icon(Icons.assessment_outlined),
                  title: Text(
                    '${report['week_start']} – ${report['week_end']}',
                  ),
                  subtitle: Text(
                    report['narrative'] as String? ??
                        'Rapor ayrıntıları çevrimiçi yenilemede yüklenir.',
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class QuizzesPage extends StatelessWidget {
  const QuizzesPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) => PageBody(
    controller: controller,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Kaynak testleri',
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const Text(
          'Doğru yanıtlar yalnızca sunucu puanlamasından sonra açılır.',
        ),
        for (final item in controller.rows('quizzes'))
          ListTile(
            leading: const Icon(Icons.quiz_outlined),
            title: Text(item['title'] as String? ?? 'Test'),
            subtitle: Text(
              '${item['question_count']} soru · ${item['quiz_type']}',
            ),
            trailing: FilledButton(
              onPressed: () => controller.startQuiz(item['id'] as String),
              child: const Text('Başlat'),
            ),
          ),
        if (controller.quizQuestions.isNotEmpty)
          _QuizRunner(controller: controller),
      ],
    ),
  );
}

class FlashcardsPage extends StatelessWidget {
  const FlashcardsPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) => PageBody(
    controller: controller,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Aralıklı tekrar',
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const Text(
          'SM-2 aralıkları ve kaynak sayfaları cihazlar arasında eşit kalır.',
        ),
        for (final item in controller.rows('flashcards'))
          Card(
            child: ListTile(
              leading: const Icon(Icons.style_outlined),
              title: Text(item['front'] as String? ?? 'Kart'),
              subtitle: Text(
                '${item['interval_days']} gün · EF ${item['ease_factor']} · s. ${(item['source_pages'] as List? ?? const []).join(', ')}',
              ),
              trailing: PopupMenuButton<int>(
                tooltip: 'Hatırlama kalitesi',
                onSelected: (quality) => controller.reviewFlashcard(
                  item['id'] as String,
                  item['version'] as int,
                  quality,
                ),
                itemBuilder: (_) => [
                  for (var quality = 0; quality <= 5; quality++)
                    PopupMenuItem(
                      value: quality,
                      child: Text('Kalite $quality'),
                    ),
                ],
              ),
            ),
          ),
      ],
    ),
  );
}

class _QuizRunner extends StatefulWidget {
  const _QuizRunner({required this.controller});
  final AppController controller;
  @override
  State<_QuizRunner> createState() => _QuizRunnerState();
}

class _QuizRunnerState extends State<_QuizRunner> {
  final answers = <String, String>{};
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Test', style: Theme.of(context).textTheme.titleLarge),
          for (final question in widget.controller.quizQuestions) ...[
            Text(question['prompt'] as String? ?? 'Soru'),
            if (question['options'] case final List options)
              RadioGroup<String>(
                groupValue: answers[question['id']],
                onChanged: (value) {
                  if (!question.containsKey('correctAnswer') && value != null) {
                    setState(() => answers[question['id'] as String] = value);
                  }
                },
                child: Column(
                  children: [
                    for (final option in options)
                      RadioListTile<String>(
                        value: option.toString(),
                        title: Text(option.toString()),
                      ),
                  ],
                ),
              )
            else
              TextField(
                enabled: !question.containsKey('correctAnswer'),
                onChanged: (value) => answers[question['id'] as String] = value,
              ),
            if (question.containsKey('correctAnswer'))
              Text(
                'Doğru: ${question['correctAnswer']} · ${question['explanation']}',
              ),
          ],
          if (!widget.controller.quizQuestions.first.containsKey(
            'correctAnswer',
          ))
            FilledButton(
              onPressed: () => widget.controller.submitQuiz(answers),
              child: const Text('Sunucuda puanla'),
            ),
        ],
      ),
    ),
  );
}

class DashboardPage extends StatelessWidget {
  const DashboardPage({super.key, required this.controller});
  final AppController controller;

  @override
  Widget build(BuildContext context) {
    final assignments = controller
        .rows('assignments')
        .where((item) => item['status'] != 'completed')
        .take(3)
        .toList();
    final exams = controller.rows('exams').take(3).toList();
    final tasks = controller
        .rows('studyTasks')
        .where((item) => item['status'] != 'completed')
        .take(3)
        .toList();
    return PageBody(
      controller: controller,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Bugünün akademik görünümü',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const SizedBox(height: 12),
          _DashboardCard(
            title: 'Bugünkü dersler',
            icon: Icons.school_outlined,
            rows: controller.rows('schedules').take(3).toList(),
            label: (item) =>
                '${item['start_time']} · ${_courseName(controller, item['course_id'])}',
            onTap: () => controller.navigate(AppSection.schedule),
          ),
          _DashboardCard(
            title: 'Yaklaşan ödevler',
            icon: Icons.task_outlined,
            rows: assignments,
            label: (item) => item['title'] as String? ?? 'Ödev',
            onTap: () => controller.navigate(AppSection.assignments),
            onComplete: (item) =>
                controller.completeAssignment(item['id'] as String),
          ),
          _DashboardCard(
            title: 'Yaklaşan sınavlar',
            icon: Icons.event_note_outlined,
            rows: exams,
            label: (item) => item['title'] as String? ?? 'Sınav',
            onTap: () => controller.navigate(AppSection.exams),
          ),
          _DashboardCard(
            title: 'Onaylı çalışma planı',
            icon: Icons.auto_awesome_outlined,
            rows: tasks,
            label: (item) => item['title'] as String? ?? 'Çalışma görevi',
            onTap: () => controller.navigate(AppSection.studyPlan),
          ),
        ],
      ),
    );
  }
}

class _DashboardCard extends StatelessWidget {
  const _DashboardCard({
    required this.title,
    required this.icon,
    required this.rows,
    required this.label,
    required this.onTap,
    this.onComplete,
  });
  final String title;
  final IconData icon;
  final List<Map<String, dynamic>> rows;
  final String Function(Map<String, dynamic>) label;
  final VoidCallback onTap;
  final ValueChanged<Map<String, dynamic>>? onComplete;
  @override
  Widget build(BuildContext context) => Card(
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    title,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                const Icon(Icons.chevron_right),
              ],
            ),
            const SizedBox(height: 8),
            if (rows.isEmpty)
              const Text('Şimdilik kayıt yok.')
            else
              for (final row in rows)
                Row(
                  children: [
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Text(label(row)),
                      ),
                    ),
                    if (onComplete != null)
                      IconButton(
                        tooltip: 'Tamamla',
                        onPressed: () => onComplete!(row),
                        icon: const Icon(Icons.check_circle_outline),
                      ),
                  ],
                ),
          ],
        ),
      ),
    ),
  );
}

class SchedulePage extends StatelessWidget {
  const SchedulePage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) {
    final rows = controller.rows('schedules');
    return PageBody(
      controller: controller,
      child: rows.isEmpty
          ? const EmptyState(
              title: 'Ders programı web uygulamasından oluşturulabilir.',
              icon: Icons.today_outlined,
            )
          : Column(
              children: [
                for (final item in rows)
                  Card(
                    child: ListTile(
                      leading: const Icon(Icons.schedule),
                      title: Text(_courseName(controller, item['course_id'])),
                      subtitle: Text(
                        '${item['start_time']}–${item['end_time']} · ${item['location'] ?? 'Konum yok'}',
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}

class CoursesPage extends StatelessWidget {
  const CoursesPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) {
    final rows = controller.rows('courses');
    return PageBody(
      controller: controller,
      child: rows.isEmpty
          ? const EmptyState(
              title: 'Henüz ders eklenmemiş.',
              icon: Icons.school_outlined,
            )
          : Column(
              children: [
                for (final item in rows)
                  Card(
                    child: ListTile(
                      leading: const CircleAvatar(
                        child: Icon(Icons.menu_book_outlined),
                      ),
                      title: Text(item['name'] as String? ?? 'Ders'),
                      subtitle: Text(
                        item['code'] as String? ?? 'Ders kodu yok',
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}

class AssignmentsPage extends StatelessWidget {
  const AssignmentsPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) {
    final rows = controller.rows('assignments');
    return PageBody(
      controller: controller,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          FilledButton.icon(
            key: const Key('add-assignment'),
            onPressed: () => showDialog<void>(
              context: context,
              builder: (_) => AssignmentDialog(controller: controller),
            ),
            icon: const Icon(Icons.add),
            label: const Text('Ödev ekle'),
          ),
          if (rows.isEmpty)
            const EmptyState(
              title: 'Henüz ödev yok.',
              icon: Icons.task_outlined,
            )
          else
            for (final item in rows)
              Card(
                color: controller.selectedEntityId == item['id']
                    ? Theme.of(context).colorScheme.primaryContainer
                    : null,
                child: ListTile(
                  title: Text(item['title'] as String? ?? 'Ödev'),
                  subtitle: Text(
                    '${item['priority'] ?? 'medium'} · ${item['due_at'] ?? 'Tarih yok'}',
                  ),
                  leading: Icon(
                    item['status'] == 'completed'
                        ? Icons.check_circle
                        : Icons.radio_button_unchecked,
                  ),
                  onTap: () => showDialog<void>(
                    context: context,
                    builder: (_) =>
                        AssignmentDialog(controller: controller, value: item),
                  ),
                  trailing: item['status'] == 'completed'
                      ? null
                      : IconButton(
                          key: Key('complete-${item['id']}'),
                          tooltip: 'Tamamla',
                          onPressed: () => controller.completeAssignment(
                            item['id'] as String,
                          ),
                          icon: const Icon(Icons.done),
                        ),
                ),
              ),
        ],
      ),
    );
  }
}

class AssignmentDialog extends StatefulWidget {
  const AssignmentDialog({super.key, required this.controller, this.value});
  final AppController controller;
  final Map<String, dynamic>? value;
  @override
  State<AssignmentDialog> createState() => _AssignmentDialogState();
}

class _AssignmentDialogState extends State<AssignmentDialog> {
  final key = GlobalKey<FormState>();
  late final title = TextEditingController(
    text: widget.value?['title'] as String?,
  );
  late final minutes = TextEditingController(
    text: '${widget.value?['estimated_minutes'] ?? 60}',
  );
  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.value == null ? 'Ödev ekle' : 'Ödevi düzenle'),
    content: Form(
      key: key,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(
              key: const Key('assignment-title'),
              controller: title,
              decoration: const InputDecoration(labelText: 'Başlık'),
              validator: (value) =>
                  (value?.trim().isEmpty ?? true) ? 'Başlık gerekli.' : null,
            ),
            TextFormField(
              key: const Key('assignment-minutes'),
              controller: minutes,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Tahmini dakika'),
              validator: (value) => (int.tryParse(value ?? '') ?? 0) > 0
                  ? null
                  : 'Pozitif bir süre girin.',
            ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Vazgeç'),
      ),
      FilledButton(
        key: const Key('save-assignment'),
        onPressed: () async {
          if (!(key.currentState?.validate() ?? false)) return;
          await widget.controller.saveAssignment({
            if (widget.value?['id'] != null) 'id': widget.value!['id'],
            'title': title.text.trim(),
            'estimated_minutes': int.parse(minutes.text),
            'priority': widget.value?['priority'] ?? 'medium',
            'status': widget.value?['status'] ?? 'pending',
          });
          if (context.mounted && widget.controller.errorMessage == null) {
            Navigator.pop(context);
          }
        },
        child: const Text('Kaydet'),
      ),
    ],
  );
}

class ExamsPage extends StatelessWidget {
  const ExamsPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) {
    final rows = controller.rows('exams');
    return PageBody(
      controller: controller,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          FilledButton.icon(
            key: const Key('add-exam'),
            onPressed: () => showDialog<void>(
              context: context,
              builder: (_) => ExamDialog(controller: controller),
            ),
            icon: const Icon(Icons.add),
            label: const Text('Sınav ekle'),
          ),
          if (rows.isEmpty)
            const EmptyState(
              title: 'Henüz sınav yok.',
              icon: Icons.event_note_outlined,
            )
          else
            for (final item in rows)
              Card(
                child: ListTile(
                  title: Text(item['title'] as String? ?? 'Sınav'),
                  subtitle: Text(
                    '${item['exam_type'] ?? 'other'} · ${item['exam_at'] ?? ''}',
                  ),
                  leading: const Icon(Icons.event_note),
                  onTap: () => showDialog<void>(
                    context: context,
                    builder: (_) =>
                        ExamDialog(controller: controller, value: item),
                  ),
                ),
              ),
        ],
      ),
    );
  }
}

class ExamDialog extends StatefulWidget {
  const ExamDialog({super.key, required this.controller, this.value});
  final AppController controller;
  final Map<String, dynamic>? value;
  @override
  State<ExamDialog> createState() => _ExamDialogState();
}

class _ExamDialogState extends State<ExamDialog> {
  final key = GlobalKey<FormState>();
  late final title = TextEditingController(
    text: widget.value?['title'] as String?,
  );
  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.value == null ? 'Sınav ekle' : 'Sınavı düzenle'),
    content: Form(
      key: key,
      child: TextFormField(
        key: const Key('exam-title'),
        controller: title,
        decoration: const InputDecoration(labelText: 'Başlık'),
        validator: (value) =>
            (value?.trim().isEmpty ?? true) ? 'Başlık gerekli.' : null,
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Vazgeç'),
      ),
      FilledButton(
        key: const Key('save-exam'),
        onPressed: () async {
          if (!(key.currentState?.validate() ?? false)) return;
          final courses = widget.controller.rows('courses');
          if (courses.isEmpty) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Önce web uygulamasından bir ders ekleyin.'),
              ),
            );
            return;
          }
          await widget.controller.saveExam({
            if (widget.value?['id'] != null) 'id': widget.value!['id'],
            'title': title.text.trim(),
            'course_id': widget.value?['course_id'] ?? courses.first['id'],
            'exam_type': widget.value?['exam_type'] ?? 'other',
            'exam_at':
                widget.value?['exam_at'] ??
                DateTime.now()
                    .add(const Duration(days: 7))
                    .toUtc()
                    .toIso8601String(),
            'preparation_level': widget.value?['preparation_level'] ?? 0,
          });
          if (context.mounted && widget.controller.errorMessage == null) {
            Navigator.pop(context);
          }
        },
        child: const Text('Kaydet'),
      ),
    ],
  );
}

class StudyPlanPage extends StatelessWidget {
  const StudyPlanPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) {
    final plans = controller.rows('plans');
    final tasks = controller.rows('studyTasks');
    return PageBody(
      controller: controller,
      child: plans.isEmpty
          ? const EmptyState(
              title: 'Çalışma planınızı web uygulamasından oluşturun.',
              icon: Icons.auto_awesome_outlined,
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final plan in plans)
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            'Plan · ${plan['status']}',
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          Text(
                            '${plan['period_start'] ?? ''} – ${plan['period_end'] ?? ''}',
                          ),
                          if (plan['status'] == 'awaiting_approval' ||
                              plan['status'] == 'approved')
                            Padding(
                              padding: const EdgeInsets.only(top: 12),
                              child: FilledButton(
                                key: Key('approve-${plan['id']}'),
                                onPressed: () => controller.approvePlan(
                                  plan['id'] as String,
                                ),
                                child: const Text('Planı onayla'),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                for (final task in tasks)
                  Card(
                    color: controller.selectedEntityId == task['id']
                        ? Theme.of(context).colorScheme.primaryContainer
                        : null,
                    child: ListTile(
                      leading: const Icon(Icons.timer_outlined),
                      title: Text(task['title'] as String? ?? 'Çalışma görevi'),
                      subtitle: Text(
                        '${task['scheduled_start'] ?? ''} · ${task['status']}',
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}

class EmailExtractionsPage extends StatelessWidget {
  const EmailExtractionsPage({super.key, required this.controller});
  final AppController controller;

  @override
  Widget build(BuildContext context) {
    final rows = controller.rows('emailExtractions');
    final selected = rows
        .where((item) => item['id'] == controller.selectedEntityId)
        .firstOrNull;
    if (selected != null) {
      final message = controller
          .rows('emailMessages')
          .where((item) => item['id'] == selected['email_message_id'])
          .firstOrNull;
      final payload =
          (selected['parsed_payload'] as Map? ?? const <String, dynamic>{})
              .cast<String, dynamic>();
      final editable = {
        'draft',
        'needs_clarification',
        'awaiting_confirmation',
      }.contains(selected['status']);
      return PageBody(
        controller: controller,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              payload['title'] as String? ?? 'Akademik e-posta taslağı',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 8),
            Text(
              '${message?['sender_name'] ?? message?['sender_address'] ?? ''}\n'
              '${message?['subject'] ?? ''}',
            ),
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Text(
                  selected['source_excerpt'] as String? ??
                      message?['safe_excerpt'] as String? ??
                      '',
                ),
              ),
            ),
            if (editable) ...[
              FilledButton(
                key: const Key('confirm-email-extraction'),
                onPressed: () =>
                    controller.confirmEmailExtraction(selected['id'] as String),
                child: const Text('Onayla'),
              ),
              OutlinedButton(
                key: const Key('reject-email-extraction'),
                onPressed: () =>
                    controller.rejectEmailExtraction(selected['id'] as String),
                child: const Text('Reddet'),
              ),
            ],
          ],
        ),
      );
    }
    return PageBody(
      controller: controller,
      child: rows.isEmpty
          ? const EmptyState(
              title: 'Henüz e-posta taslağı yok.',
              icon: Icons.mark_email_unread_outlined,
            )
          : Column(
              children: [
                for (final item in rows)
                  Card(
                    child: ListTile(
                      leading: const Icon(Icons.mark_email_unread_outlined),
                      title: Text(
                        ((item['parsed_payload'] as Map?)?['title']
                                as String?) ??
                            'Akademik taslak',
                      ),
                      subtitle: Text(
                        '${item['extraction_type']} · ${item['status']}',
                      ),
                      onTap: () => controller.navigate(
                        AppSection.email,
                        entityId: item['id'] as String,
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}

class NotificationsPage extends StatelessWidget {
  const NotificationsPage({super.key, required this.controller});
  final AppController controller;
  @override
  Widget build(BuildContext context) {
    final rows = controller.rows('notifications');
    return PageBody(
      controller: controller,
      child: rows.isEmpty
          ? const EmptyState(
              title: 'Henüz bildirim yok.',
              icon: Icons.notifications_none,
            )
          : Column(
              children: [
                for (final item in rows)
                  Card(
                    child: ListTile(
                      leading: const Icon(Icons.notifications_outlined),
                      title: Text(item['title'] as String? ?? 'Bildirim'),
                      subtitle: Text(item['body'] as String? ?? ''),
                      trailing: item['read_at'] == null
                          ? const Icon(Icons.mark_email_unread_outlined)
                          : const Icon(Icons.drafts_outlined),
                      onTap: item['read_at'] == null
                          ? () => controller.markNotificationRead(
                              item['id'] as String,
                            )
                          : null,
                    ),
                  ),
              ],
            ),
    );
  }
}

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key, required this.controller});
  final AppController controller;
  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  late Map<String, dynamic> values = {...widget.controller.preferences};
  static const switches = {
    'email_enabled': 'E-posta bildirimleri',
    'push_enabled': 'Push bildirimleri',
    'daily_summary_enabled': 'Günlük özet',
    'evening_summary_enabled': 'Akşam özeti',
    'assignment_reminders_enabled': 'Ödev hatırlatmaları',
    'exam_reminders_enabled': 'Sınav hatırlatmaları',
  };
  @override
  Widget build(BuildContext context) => PageBody(
    controller: widget.controller,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Tema', style: Theme.of(context).textTheme.titleLarge),
        SegmentedButton<ThemeMode>(
          segments: const [
            ButtonSegment(value: ThemeMode.system, label: Text('Sistem')),
            ButtonSegment(value: ThemeMode.light, label: Text('Açık')),
            ButtonSegment(value: ThemeMode.dark, label: Text('Koyu')),
          ],
          selected: {widget.controller.themeMode},
          onSelectionChanged: (selection) =>
              widget.controller.setTheme(selection.first),
        ),
        const SizedBox(height: 20),
        Text(
          'Bildirim tercihleri',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        for (final entry in switches.entries)
          SwitchListTile(
            title: Text(entry.value),
            value: values[entry.key] as bool? ?? true,
            onChanged: (value) => setState(() => values[entry.key] = value),
          ),
        FilledButton(
          key: const Key('save-preferences'),
          onPressed: () => widget.controller.savePreferences(values),
          child: const Text('Tercihleri kaydet'),
        ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: widget.controller.signOut,
          icon: const Icon(Icons.logout),
          label: const Text('Güvenli çıkış yap'),
        ),
      ],
    ),
  );
}

String _courseName(AppController controller, dynamic id) {
  final course = controller
      .rows('courses')
      .where((item) => item['id'] == id)
      .firstOrNull;
  return course?['name'] as String? ?? 'Ders';
}
