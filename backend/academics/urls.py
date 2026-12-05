from django.urls import path

from .views import CurrentUserView, LoginView, LogoutView, RegisterView, csrf_token_view
from .admin_views import AdminAccountsView, AdminAccountActionView
from .academic_views import (
    CoursesView,
    EnrollmentsView,
    EnrollmentRemoveView,
    ChangeRequestsView,
    AssignmentsView,
    SubmissionsView,
    GradesView,
    GradePublishView,
    AnnouncementsView,
)

urlpatterns = [
    path("announcements/", AnnouncementsView.as_view(), name="announcements"),
    path("grades/<uuid:grade_id>/publish/", GradePublishView.as_view(), name="grade-publish"),
    path("grades/", GradesView.as_view(), name="grades"),
    path("submissions/", SubmissionsView.as_view(), name="submissions"),
    path("assignments/", AssignmentsView.as_view(), name="assignments"),
    path("change-requests/", ChangeRequestsView.as_view(), name="change-requests"),
    path("enrollments/remove/", EnrollmentRemoveView.as_view(), name="enrollment-remove"),
    path("enrollments/", EnrollmentsView.as_view(), name="enrollments"),
    path("courses/", CoursesView.as_view(), name="courses"),
    path("admin/accounts/", AdminAccountsView.as_view(), name="admin-accounts"),
    path("admin/accounts/<uuid:profile_id>/<str:action>/", AdminAccountActionView.as_view(), name="admin-account-action"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("me/", CurrentUserView.as_view(), name="current-user"),
    path("login/", LoginView.as_view(), name="login"),
    path("csrf/", csrf_token_view, name="csrf-token"),
    path("register/", RegisterView.as_view(), name="register"),
]
