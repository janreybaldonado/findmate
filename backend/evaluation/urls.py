from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("staff/timestudy", views.TimeStudyViewSet, basename="timestudy")
router.register("staff/pilotlog", views.PilotLogViewSet, basename="pilotlog")

urlpatterns = [
    path("evaluation/instrument/", views.InstrumentView.as_view()),
    path("evaluation/submit/", views.SubmitView.as_view()),
    path("evaluation/status/", views.MyStatusView.as_view()),
    path("staff/evaluation/results/", views.ResultsView.as_view()),
    path("staff/evaluation/responses.csv", views.ResultsCsvView.as_view()),
    path("", include(router.urls)),
]
