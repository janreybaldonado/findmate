from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("catalog", views.PublicItemViewSet, basename="public-items")
router.register("categories", views.CategoryListView, basename="categories")
router.register("locations", views.LocationListView, basename="locations")
router.register("staff/items", views.StaffItemViewSet, basename="staff-items")

urlpatterns = [
    path("staff/dashboard/", views.DashboardView.as_view()),
    path("staff/retention/", views.RetentionView.as_view()),
    path("staff/retention/dispose/", views.DisposeView.as_view()),
    path("staff/reports/disposal.csv", views.DisposalReportCsvView.as_view()),
    path("", include(router.urls)),
]
