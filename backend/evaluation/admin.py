from django.contrib import admin

from .models import PilotLogEntry, SurveyResponse, TimeStudySample

admin.site.register(SurveyResponse)
admin.site.register(TimeStudySample)
admin.site.register(PilotLogEntry)
