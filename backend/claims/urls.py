from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("claims", views.ClaimViewSet, basename="claims")
router.register("staff/claims", views.StaffClaimViewSet, basename="staff-claims")

urlpatterns = [
    path("staff/scan/", views.ScanView.as_view()),
    path("", include(router.urls)),
]
