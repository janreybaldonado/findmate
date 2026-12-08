from django.urls import path

from . import views

urlpatterns = [
    path("staff/audit/", views.AuditLogListView.as_view()),
    path("staff/audit/export.csv", views.AuditLogCsvView.as_view()),
]
