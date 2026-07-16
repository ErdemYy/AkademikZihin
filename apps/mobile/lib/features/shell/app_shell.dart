import 'package:flutter/material.dart';

import '../../app/app_controller.dart';
import '../academic/academic_pages.dart';

class AppShell extends StatelessWidget {
  const AppShell({super.key, required this.controller});
  final AppController controller;

  static const labels = {
    AppSection.dashboard: 'Ana ekran',
    AppSection.schedule: 'Bugünün programı',
    AppSection.courses: 'Dersler',
    AppSection.assignments: 'Ödevler',
    AppSection.exams: 'Sınavlar',
    AppSection.studyPlan: 'Çalışma planı',
    AppSection.focus: 'Odak oturumu',
    AppSection.grades: 'Notlar',
    AppSection.attendance: 'Devam',
    AppSection.documents: 'Belgeler',
    AppSection.quizzes: 'Testler',
    AppSection.flashcards: 'Bilgi kartları',
    AppSection.rag: 'Kaynaklara sor',
    AppSection.analytics: 'Analitik ve raporlar',
    AppSection.email: 'E-posta taslakları',
    AppSection.notifications: 'Bildirimler',
    AppSection.settings: 'Ayarlar',
  };

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: controller.section == AppSection.dashboard,
    onPopInvokedWithResult: (didPop, _) {
      if (!didPop) controller.navigate(AppSection.dashboard);
    },
    child: Scaffold(
      appBar: AppBar(
        title: Text(labels[controller.section]!),
        actions: [
          IconButton(
            tooltip: 'Yenile',
            onPressed: controller.load,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      drawer: NavigationDrawer(
        selectedIndex: AppSection.values.indexOf(controller.section),
        onDestinationSelected: (index) {
          Navigator.pop(context);
          controller.navigate(AppSection.values[index]);
        },
        children: [
          const Padding(
            padding: EdgeInsets.fromLTRB(28, 24, 16, 12),
            child: Text(
              'AkademikZihin',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 20),
            ),
          ),
          for (final section in AppSection.values)
            NavigationDrawerDestination(
              icon: Icon(_icon(section)),
              label: Text(labels[section]!),
            ),
        ],
      ),
      body: SafeArea(child: _page()),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _bottomSections
            .indexOf(controller.section)
            .clamp(0, _bottomSections.length - 1),
        onDestinationSelected: (index) =>
            controller.navigate(_bottomSections[index]),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            selectedIcon: Icon(Icons.home),
            label: 'Ana ekran',
          ),
          NavigationDestination(
            icon: Icon(Icons.today_outlined),
            label: 'Program',
          ),
          NavigationDestination(
            icon: Icon(Icons.task_outlined),
            label: 'Ödevler',
          ),
          NavigationDestination(
            icon: Icon(Icons.event_note_outlined),
            label: 'Sınavlar',
          ),
          NavigationDestination(
            icon: Icon(Icons.auto_awesome_outlined),
            label: 'Plan',
          ),
        ],
      ),
    ),
  );

  static const _bottomSections = [
    AppSection.dashboard,
    AppSection.schedule,
    AppSection.assignments,
    AppSection.exams,
    AppSection.studyPlan,
  ];

  Widget _page() => switch (controller.section) {
    AppSection.dashboard => DashboardPage(controller: controller),
    AppSection.schedule => SchedulePage(controller: controller),
    AppSection.courses => CoursesPage(controller: controller),
    AppSection.assignments => AssignmentsPage(controller: controller),
    AppSection.exams => ExamsPage(controller: controller),
    AppSection.studyPlan => StudyPlanPage(controller: controller),
    AppSection.focus => FocusSessionPage(controller: controller),
    AppSection.grades => GradeOverviewPage(controller: controller),
    AppSection.attendance => AttendanceOverviewPage(controller: controller),
    AppSection.documents => DocumentsPage(controller: controller),
    AppSection.quizzes => QuizzesPage(controller: controller),
    AppSection.flashcards => FlashcardsPage(controller: controller),
    AppSection.rag => RagPage(controller: controller),
    AppSection.analytics => AnalyticsPage(controller: controller),
    AppSection.email => EmailExtractionsPage(controller: controller),
    AppSection.notifications => NotificationsPage(controller: controller),
    AppSection.settings => SettingsPage(controller: controller),
  };

  static IconData _icon(AppSection section) => switch (section) {
    AppSection.dashboard => Icons.home_outlined,
    AppSection.schedule => Icons.today_outlined,
    AppSection.courses => Icons.school_outlined,
    AppSection.assignments => Icons.task_outlined,
    AppSection.exams => Icons.event_note_outlined,
    AppSection.studyPlan => Icons.auto_awesome_outlined,
    AppSection.focus => Icons.timer_outlined,
    AppSection.grades => Icons.grade_outlined,
    AppSection.attendance => Icons.fact_check_outlined,
    AppSection.documents => Icons.description_outlined,
    AppSection.quizzes => Icons.quiz_outlined,
    AppSection.flashcards => Icons.style_outlined,
    AppSection.rag => Icons.question_answer_outlined,
    AppSection.analytics => Icons.insights_outlined,
    AppSection.email => Icons.mark_email_unread_outlined,
    AppSection.notifications => Icons.notifications_outlined,
    AppSection.settings => Icons.settings_outlined,
  };
}
